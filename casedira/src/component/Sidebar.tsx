import { useEffect, useId, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { NavLink, useLocation } from 'react-router-dom'
import { accessInWords, navState } from '../abilities'
import { PATHS, STAFF_ROUTES, type NavItem as NavMeta, type StaffRoute } from '../routes'
import { useApp } from '../state/AppContext'
import BrandLogo from './BrandLogo'

// The sidebar is the staff routes that have a `nav`; what each person sees of it is `navState` (abilities.ts):
// a link for what they may open, a greyed item with the reason for what belongs to their role's area but
// not to their permissions, and nothing for the rest.
type NavRoute = StaffRoute & { nav: NavMeta }
const NAV_ROUTES = STAFF_ROUTES.filter((r): r is NavRoute => r.nav !== undefined)

/**
 * Does another sidebar item own this page? `/staff/invite` has its own item, so it must not also
 * light up `/staff`. (A nested page with no item of its own, like `/staff/history`, still belongs to
 * its parent.)
 */
const ownedByAnotherItem = (route: NavRoute, pathname: string) =>
  NAV_ROUTES.some(
    (other) =>
      other !== route &&
      other.path.startsWith(`${route.path}/`) &&
      (pathname === other.path || pathname.startsWith(`${other.path}/`)),
  )

function NavItem({ route, badge }: { route: NavRoute; badge?: number }) {
  const { pathname } = useLocation()

  // NavLink sets aria-current="page" on the active link; the aria-[current=page] classes style it.
  // Without `end`, it stays active on the nested pages too (/staff is active on /staff/history).
  return (
    <NavLink
      to={route.path}
      end={route.path === PATHS.dashboard || ownedByAnotherItem(route, pathname)}
      className="flex items-center gap-[22px] rounded-[14px] px-5 py-4 text-left text-[17px] font-normal transition-colors duration-150 hover:bg-line aria-[current=page]:bg-brand-soft aria-[current=page]:text-brand phone:px-3.5 phone:py-2.5 phone:whitespace-nowrap"
    >
      <i className="w-5 shrink-0 text-center text-brand not-italic">{route.nav.icon}</i>
      {route.label}
      {badge ? (
        <span className="ml-auto rounded-full bg-primary px-2 text-xs font-semibold text-white">
          {badge}
        </span>
      ) : null}
    </NavLink>
  )
}

/**
 * An item of this person's own area that their permissions do not include: shown so they know it exists,
 * but greyed and not a link at all (no `href`, nothing to click or activate). It stays focusable so the
 * reason can be read with the keyboard and by a screen reader (`aria-describedby`); on hover or focus the
 * reason also shows as a tooltip. The tooltip is drawn in a portal at fixed coordinates because the
 * `<nav>` scrolls and would cut a tooltip off at its edge.
 */
function DisabledNavItem({ route }: { route: NavRoute }) {
  const reasonId = useId()
  const ref = useRef<HTMLSpanElement>(null)
  const [at, setAt] = useState<{ top: number; left: number; below: boolean } | null>(null)

  const needs = accessInWords(route.access)
  const reason = `You don't have permission to open ${route.label}.${needs ? ` It needs: ${needs}.` : ''} Ask a supervisor if you need it.`

  const show = () => {
    const box = ref.current?.getBoundingClientRect()
    if (!box) return
    // On the phone the sidebar is a strip across the top: the reason goes under the item, not beside it.
    const below = window.matchMedia('(max-width: 860px)').matches
    const width = 260
    const left = below ? Math.min(Math.max(8, box.left), window.innerWidth - width - 8) : box.right + 12
    setAt({ top: below ? box.bottom + 8 : box.top + box.height / 2, left, below })
  }
  const hide = () => setAt(null)

  return (
    <>
      <span
        ref={ref}
        role="link"
        aria-disabled="true"
        tabIndex={0}
        aria-describedby={reasonId}
        onMouseEnter={show}
        onMouseLeave={hide}
        onFocus={show}
        onBlur={hide}
        onKeyDown={(e) => {
          if (e.key === 'Escape') hide()
        }}
        data-nav-state="disabled"
        className="flex cursor-not-allowed items-center gap-[22px] rounded-[14px] px-5 py-4 text-left text-[17px] font-normal text-mute opacity-60 select-none phone:px-3.5 phone:py-2.5 phone:whitespace-nowrap"
      >
        <i className="w-5 shrink-0 text-center not-italic">{route.nav.icon}</i>
        {route.label}
      </span>
      <span id={reasonId} className="sr-only">
        {reason}
      </span>
      {at &&
        createPortal(
          <div
            role="presentation"
            aria-hidden="true"
            style={{ top: at.top, left: at.left }}
            className={`pointer-events-none fixed z-50 w-[260px] rounded-[10px] bg-ink px-3 py-2 text-sm leading-snug text-canvas shadow-float ${at.below ? '' : '-translate-y-1/2'}`}
          >
            {reason}
          </div>,
          document.body,
        )}
    </>
  )
}

/**
 * Brings the current page's item into view inside the nav. On a phone the nav is a strip that scrolls
 * sideways and the footer items (Contact us / Help, Log out) sit at its far end, so a direct visit or a
 * refresh would leave the highlighted item out of sight. Only the nav itself scrolls, never the page, and
 * an item that is already fully in view is left alone (no movement on a normal click).
 */
function revealCurrentItem(nav: HTMLElement) {
  const current = nav.querySelector('[aria-current="page"]')
  if (!current) return
  const box = nav.getBoundingClientRect()
  const item = current.getBoundingClientRect()
  if (item.left < box.left || item.right > box.right) {
    nav.scrollLeft += item.left - box.left - (box.width - item.width) / 2
  }
  if (item.top < box.top || item.bottom > box.bottom) {
    nav.scrollTop += item.top - box.top - (box.height - item.height) / 2
  }
}

export default function Sidebar() {
  const { overdueTasks, user } = useApp()
  const { pathname } = useLocation()
  const navRef = useRef<HTMLElement>(null)

  useEffect(() => {
    const nav = navRef.current
    if (!nav) return
    revealCurrentItem(nav)
    // The web font arrives after first paint and widens every item (a rotation or a resize moves them
    // too), which can push the one we just brought into view back over the edge. Watching the items'
    // sizes catches all of those; it does not fire when the person scrolls the strip themselves.
    const watcher = new ResizeObserver(() => revealCurrentItem(nav))
    watcher.observe(nav)
    for (const item of nav.children) watcher.observe(item)
    return () => watcher.disconnect()
  }, [pathname])

  // What each item is for this person: a link, greyed with the reason, or not shown at all. (Typing the
  // URL of a page they may not open still gets the "no access" page: this is a convenience, the server decides.)
  const items = NAV_ROUTES.map((route) => ({ route, state: navState(user, route.access, route.nav.area) })).filter(
    (item) => item.state !== 'hidden',
  )
  const mainItems = items.filter(({ route }) => !route.nav.footer)
  const footerItems = items.filter(({ route }) => route.nav.footer)
  const renderItem = ({ route, state }: (typeof items)[number]) =>
    state === 'enabled' ? (
      <NavItem key={route.path} route={route} badge={route.nav.overdueBadge ? overdueTasks : undefined} />
    ) : (
      <DisabledNavItem key={route.path} route={route} />
    )

  return (
    // The sidebar itself never scrolls: the logo is a fixed block at the top and only <nav> scrolls, so
    // the brand stays put however many items there are or however short the window is. `top-[34px]` is
    // where it rests (20px page margin + 14px shell padding), so it does not move at all when the page scrolls.
    <aside className="sticky top-[34px] flex h-[calc(100vh-68px)] flex-col gap-1.5 overflow-hidden rounded-[22px] bg-soft px-3.5 py-6 phone:static phone:h-auto phone:flex-row phone:overflow-visible phone:rounded-2xl phone:p-2">
      <div className="shrink-0 pt-1.5 pb-7 text-center text-brand phone:hidden">
        <BrandLogo />
      </div>

      {/* -m-1 p-1: room for the 4px focus ring, which a scroll container would otherwise cut off at its edge. */}
      <nav
        ref={navRef}
        aria-label="Main"
        className="-m-1 flex min-h-0 min-w-0 flex-1 flex-col gap-1.5 overflow-y-auto overscroll-contain p-1 phone:flex-row phone:overflow-x-auto phone:overflow-y-hidden"
      >
        {mainItems.map(renderItem)}

        <div className="flex-1 phone:hidden" />
        {footerItems.map(renderItem)}
      </nav>
    </aside>
  )
}
