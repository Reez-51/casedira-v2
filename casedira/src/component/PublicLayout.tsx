import type { ReactNode } from 'react'
import { Link, Outlet } from 'react-router-dom'
import { PATHS } from '../routes'

/**
 * The frame of the public pages that are not the sign-in card: the case-submission form, the
 * paralegal application and their status checks, and the 404 page for signed-out visitors.
 * Wide enough for a form, themed with the app's tokens, with a way back to staff sign-in.
 */
export default function PublicLayout({ children }: { children?: ReactNode }) {
  return (
    <div className="min-h-screen bg-surface px-4 py-8">
      <header className="mx-auto mb-8 flex max-w-3xl items-center justify-between gap-4">
        <span className="font-display text-2xl font-bold tracking-[0.06em] text-brand">
          CASEDIRA
        </span>
        <Link to={PATHS.login} className="text-sm font-medium text-brand hover:underline">
          Staff sign in
        </Link>
      </header>

      <main className="mx-auto max-w-3xl">{children ?? <Outlet />}</main>
    </div>
  )
}
