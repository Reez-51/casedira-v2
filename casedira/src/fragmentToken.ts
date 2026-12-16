/**
 * The emailed links (`/reset-password`, `/accept-invite`) carry their one-time token in the URL
 * #fragment, e.g. `/reset-password#token=...`, so it never reaches a server log or a Referer
 * header. The page reads it from `location.hash` and then clears it from the address bar.
 * Pure, so it is unit-tested; the hook that clears the address bar is `useFragmentToken`.
 */

/** Tokens are opaque; this only stops absurd values (a megabyte in the address bar) being kept. */
const MAX_TOKEN_LENGTH = 2048

/** `#token=abc` -> `abc`. Anything else (no fragment, no token, an empty or oversized one) -> null. */
export function readFragmentToken(hash: string): string | null {
  const params = new URLSearchParams(hash.startsWith('#') ? hash.slice(1) : hash)
  const token = params.get('token')
  return token && token.length <= MAX_TOKEN_LENGTH ? token : null
}
