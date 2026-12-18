import type { ReactNode } from 'react'
import { Outlet } from 'react-router-dom'
import SiteLayout from './site/SiteLayout'

/**
 * The frame of the public pages that are forms: the case-submission form, the paralegal application and
 * their status checks, and the 404 page for signed-out visitors. The public website's header and footer
 * around a column wide enough for a form, themed with the app's tokens.
 */
export default function PublicLayout({ children }: { children?: ReactNode }) {
  return (
    <SiteLayout>
      <div className="mx-auto w-full max-w-3xl px-4 py-10 phone:py-6">{children ?? <Outlet />}</div>
    </SiteLayout>
  )
}
