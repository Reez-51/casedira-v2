import type { ReactNode } from 'react'
import { Navigate, Outlet, useLocation, useParams } from 'react-router-dom'
import type { Access } from '../permissions'
import Forbidden from '../pages/Forbidden'
import NotFound from '../pages/NotFound'
import { PATHS, paramsAreIds } from '../routes'
import { useApp } from '../state/AppContext'
import { useCan } from '../state/useCan'

/** Shown while the session is being restored (a page load or refresh), before we know who this is. */
export function SessionSplash() {
  return (
    <div className="flex min-h-screen items-center justify-center">
      <p className="text-sm text-gray-500">Restoring your staff session...</p>
    </div>
  )
}

/**
 * Everything inside needs a signed-in staff member. While the session is being restored it waits;
 * if there is none it goes to the sign-in page and remembers where the person was headed, so
 * signing in lands them back there.
 */
export function RequireAuth() {
  const { authenticated, authLoading } = useApp()
  const location = useLocation()

  if (authLoading) return <SessionSplash />

  if (!authenticated) {
    return <Navigate to={PATHS.login} replace state={{ from: location }} />
  }

  return <Outlet />
}

/**
 * One screen of the staff area: a 404 if its URL ids can't be real ids, a "no access" page if the
 * person's permissions don't allow it, otherwise the screen. This is a convenience: the server
 * enforces the same rules whatever the client shows.
 */
export function RequireAccess({
  access,
  children,
}: {
  access?: Access
  children: ReactNode
}) {
  const params = useParams()
  const can = useCan()

  if (!paramsAreIds(params)) return <NotFound />
  if (!can(access, params)) return <Forbidden access={access} />

  return children
}
