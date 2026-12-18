import type { ReactNode } from 'react'
import { Outlet } from 'react-router-dom'
import CaseDrawer from './CaseDrawer'
import Sidebar from './Sidebar'
import Toast from './Toast'
import Topbar from './Topbar'

/**
 * The app shell: sidebar + top bar on every page, the routed page in <main>. A layout route
 * renders its <Outlet />; the 404 page (which is not inside any route group) passes `children`.
 */
export default function Layout({ children }: { children?: ReactNode }) {
  return (
    <>
      {/* `phone:grid-rows-[auto_1fr]`: on a phone the sidebar is a strip ABOVE the page, in a grid that is at
          least one screen tall. With two auto rows, a short page (Help, Sign out, 404) leaves empty height that
          the grid hands out to BOTH rows, so the strip balloons and its items stretch. The page row takes it all. */}
      <div className="mx-auto grid min-h-[calc(100vh-40px)] max-w-[1500px] grid-cols-[260px_1fr] gap-5 rounded-[30px] bg-surface p-3.5 phone:grid-cols-1 phone:grid-rows-[auto_1fr] phone:gap-2.5 phone:rounded-[20px] phone:p-2">
        <Sidebar />
        <div className="min-w-0 pt-1.5 pr-2.5 pb-5 phone:p-0">
          <Topbar />
          <main>
            {children ?? <Outlet />}
          </main>
        </div>
      </div>
      <CaseDrawer />
      <Toast />
    </>
  )
}
