/**
 * What the two password-reset calls accept, from the backend's OpenAPI document
 * (`POST /auth/forgot-password`, `POST /auth/reset-password`). Pure (no React), so it is unit-tested.
 * The password rules themselves are in `./password.ts` (the same schema as accepting an invitation).
 */
import { looksLikeEmail } from './invite.ts'

/** `token` of `POST /auth/reset-password`: "minLength 16, maxLength 512". */
export const RESET_TOKEN_MIN_LENGTH = 16
export const RESET_TOKEN_MAX_LENGTH = 512

/** A token the endpoint could even consider. Anything else is a bad link: don't ask the server. */
export function isPlausibleResetToken(token: unknown): token is string {
  return (
    typeof token === 'string' &&
    token.length >= RESET_TOKEN_MIN_LENGTH &&
    token.length <= RESET_TOKEN_MAX_LENGTH &&
    !/\s/.test(token)
  )
}

/** `email` of `POST /auth/forgot-password`: an address of at most 254 characters ("trimmed and lower-cased" by the server). */
export const FORGOT_EMAIL_MAX_LENGTH = 254

/** Why the address cannot be sent, in a sentence; `null` when it can. */
export function forgotEmailProblem(raw: string): string | null {
  const email = raw.trim()
  if (email === '') return 'Enter the email address of your CaseDira account.'
  if (email.length > FORGOT_EMAIL_MAX_LENGTH) return `Use at most ${FORGOT_EMAIL_MAX_LENGTH} characters.`
  if (!looksLikeEmail(email)) return 'That does not look like an email address. Check it for typing mistakes.'
  return null
}

/**
 * The one answer the page gives once the request was accepted. The API answers the same way whether
 * or not an account exists for the address (and even when the request is throttled), so this page
 * must never say or hint which: the text does not depend on anything the server sent.
 */
export const FORGOT_CONFIRMATION =
  'If that email address belongs to a CaseDira staff account, a link to choose a new password is on its way. The link works once and expires after a limited time.'
