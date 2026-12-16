import type { ReactNode } from 'react'
import { Outlet } from 'react-router-dom'

/**
 * The frame of the sign-in page and its sibling pages (forgot / reset password, accept an
 * invitation): the centred white card with the CaseDira heading. It is the sign-in page's own
 * frame, unchanged, lifted out so those pages share it.
 */
export function AuthShell({ children }: { children: ReactNode }) {
  return (
    <main className="flex min-h-screen items-center justify-center bg-surface px-4 py-10">
      <section className="w-full max-w-md rounded-2xl bg-white p-8 shadow-sm">
        <div className="mb-8">
          <h1 className="text-3xl font-bold tracking-tight text-primary">
            CaseDira
          </h1>
          <p className="mt-2 text-sm text-gray-500">
            Staff workspace
          </p>
        </div>

        {children}
      </section>
    </main>
  )
}

/** Layout route for the public sign-in family. The page itself renders in the card. */
export default function AuthLayout() {
  return (
    <AuthShell>
      <Outlet />
    </AuthShell>
  )
}
