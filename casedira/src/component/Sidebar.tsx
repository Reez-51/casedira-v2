import { NavLink } from 'react-router-dom'
import { APP_ROUTES, PATHS, type AppRoute } from '../routes'
import { useApp } from '../state/AppContext'

const MAIN_ROUTES = APP_ROUTES.filter((r) => !r.footer)
const FOOTER_ROUTES = APP_ROUTES.filter((r) => r.footer)

function NavItem({ route, badge }: { route: AppRoute; badge?: number }) {
  // NavLink sets aria-current="page" on the active link; the aria-[current=page] classes style it.
  return (
    <NavLink
      to={route.path}
      end={route.path === PATHS.home}
      className="flex items-center gap-[22px] rounded-[14px] px-5 py-4 text-left text-[17px] font-normal transition-colors duration-150 hover:bg-line aria-[current=page]:bg-brand-soft aria-[current=page]:text-brand phone:px-3.5 phone:py-2.5 phone:whitespace-nowrap"
    >
      <i className="w-5 shrink-0 text-center text-brand not-italic">{route.icon}</i>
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
  const { lateActions } = useApp()

  return (
    <aside className="sticky top-5 flex h-[calc(100vh-68px)] flex-col gap-1.5 overflow-auto rounded-[22px] bg-soft px-3.5 py-6 phone:static phone:h-auto phone:flex-row phone:overflow-x-auto phone:rounded-2xl phone:p-2">
      <div className="pt-1.5 pb-7 text-center text-brand phone:hidden">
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

      {MAIN_ROUTES.map((route) => (
        <NavItem
          key={route.path}
          route={route}
          badge={route.overdueBadge ? lateActions.length : undefined}
        />
      ))}

      <div className="flex-1 phone:hidden" />
      {FOOTER_ROUTES.map((route) => (
        <NavItem key={route.path} route={route} />
      ))}
    </aside>
  )
}
