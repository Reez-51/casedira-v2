import { Navigate, useParams } from 'react-router-dom'
import { isPlausibleInviteToken } from '../../../forms/invite'
import { PATHS } from '../../../routes'

/**
 * `/accept-invite/:token`: an invitation link with the token in the PATH.
 *
 * The backend's emails link to `/accept-invite#token=...`, which keeps the token in the #fragment: a fragment
 * is never sent to a server, so it cannot end up in hosting logs. A token in the path is sent to the host with
 * the page request (the first and only time). So this route does not show a page of its own: it moves the
 * token into the #fragment form and REPLACES the history entry, and the one existing page (`/accept-invite`)
 * does the rest (it reads the token, removes it from the address bar, asks for a password, and calls
 * `POST /auth/accept-invite`). A token that could never work is dropped, and that page says the link is
 * incomplete. Nothing here reads the token for any other purpose, and it is never logged or shown.
 */
export default function AcceptInviteTokenPage() {
  const { token } = useParams()

  const to = isPlausibleInviteToken(token)
    ? { pathname: PATHS.acceptInvite, hash: `#token=${encodeURIComponent(token)}` }
    : { pathname: PATHS.acceptInvite }

  return <Navigate to={to} replace />
}
