import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { PATHS } from '../routes'
import { useFragmentToken } from '../state/useFragmentToken'

/*
 * The pages that sit in the white sign-in card next to the login form: forgot password, reset
 * password, accept an invitation. The card is white in light AND dark mode, so these use fixed
 * grey/primary colours like the login form does, not the theme tokens (which flip in dark mode).
 */

export function CardPage({ title, children }: { title: string; children: ReactNode }) {
  return (
    <>
      <h2 className="text-xl font-semibold text-gray-900">{title}</h2>
      <div className="mt-2 space-y-3 text-sm text-gray-500">{children}</div>
      <Link
        to={PATHS.login}
        className="mt-6 inline-block text-sm font-semibold text-primary hover:underline"
      >
        Back to sign in
      </Link>
    </>
  )
}

/** A card page that is not built yet. */
export function AuthPlaceholder({ title, description }: { title: string; description?: string }) {
  return (
    <CardPage title={title}>
      {description && <p>{description}</p>}
      <p>This screen is not built yet.</p>
    </CardPage>
  )
}

/**
 * A page an emailed link opens. It reads the one-time token from the #fragment and clears it from
 * the address bar (useFragmentToken); the form that uses the token is not built yet. The token
 * itself is never shown.
 */
export function EmailLinkPage({ title, description }: { title: string; description?: string }) {
  const token = useFragmentToken()

  return (
    <CardPage title={title}>
      {description && <p>{description}</p>}
      {token ? (
        <p>Your link was recognised. This screen is not built yet.</p>
      ) : (
        <p role="alert" className="text-red-700">
          This link is missing its token or is incomplete. Open the link from your email again, or
          ask for a new one.
        </p>
      )}
    </CardPage>
  )
}
