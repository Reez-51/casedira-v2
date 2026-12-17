import { NavLink, useLocation } from 'react-router-dom'
import { PATHS, STAFF_ROUTES, type NavItem as NavMeta, type StaffRoute } from '../routes'
import { useApp } from '../state/AppContext'
import { useCan } from '../state/useCan'

// The sidebar is the staff routes that have a `nav`; who sees which is decided by `access`.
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
      end={route.path === PATHS.home || ownedByAnotherItem(route, pathname)}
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

export default function Sidebar() {
  const { overdueTasks } = useApp()
  const can = useCan()

  // Only what this person may open. (Typing the URL of a hidden page still gets the "no access" page.)
  const visible = NAV_ROUTES.filter((route) => can(route.access))
  const mainRoutes = visible.filter((route) => !route.nav.footer)
  const footerRoutes = visible.filter((route) => route.nav.footer)

  return (
    // The sidebar itself never scrolls: the logo is a fixed block at the top and only <nav> scrolls, so
    // the brand stays put however many items there are or however short the window is. `top-[34px]` is
    // where it rests (20px page margin + 14px shell padding), so it does not move at all when the page scrolls.
    <aside className="sticky top-[34px] flex h-[calc(100vh-68px)] flex-col gap-1.5 overflow-hidden rounded-[22px] bg-soft px-3.5 py-6 phone:static phone:h-auto phone:flex-row phone:overflow-visible phone:rounded-2xl phone:p-2">
      <div className="shrink-0 pt-1.5 pb-7 text-center text-brand phone:hidden">
        <svg
          className="mx-auto mb-1"
          width="64"
          height="36"
          viewBox="0 0 64 36"
          fill="none"
          stroke="currentColor"
          strokeWidth="3"
          strokeLinecap="round"
          aria-hidden="true"
        >
          <path d="M4 30C10 10 26 3 40 6c10 2 17 9 20 20" />
          <path d="M14 30c5-9 14-14 24-13 8 1 12 6 14 13" />
        </svg>
        <b className="font-display text-2xl/tight font-bold tracking-[0.06em]">CASEDIRA</b>
      </div>

      {/* -m-1 p-1: room for the 4px focus ring, which a scroll container would otherwise cut off at its edge. */}
      <nav
        aria-label="Main"
        className="-m-1 flex min-h-0 min-w-0 flex-1 flex-col gap-1.5 overflow-y-auto overscroll-contain p-1 phone:flex-row phone:overflow-x-auto phone:overflow-y-hidden"
      >
        {mainRoutes.map((route) => (
          <NavItem
            key={route.path}
            route={route}
            badge={route.nav.overdueBadge ? overdueTasks : undefined}
          />
        ))}

        <div className="flex-1 phone:hidden" />
        {footerRoutes.map((route) => (
          <NavItem key={route.path} route={route} />
        ))}
      </nav>
    </aside>
  )
}
