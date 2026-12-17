import { useEffect, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { readFragmentToken } from '../fragmentToken'

/**
 * For the pages an emailed link opens (`/reset-password#token=...`, `/accept-invite#token=...`):
 * returns the one-time token and removes the #fragment from the address bar, as the API
 * documentation asks, so the token doesn't sit in the URL, the history or a screenshot.
 *
 * The token is captured from the first render, so clearing the address bar can't lose it. A NEW
 * token that arrives later replaces it: pasting a re-sent link into the same tab changes only the
 * #fragment, which the browser treats as the same page (no reload), so the page would otherwise keep
 * the old, rejected token and never see the new one.
 */
export function useFragmentToken(): string | null {
  const { pathname, search, hash } = useLocation()
  const navigate = useNavigate()
  const [held, setHeld] = useState(() => readFragmentToken(window.location.hash))

  const incoming = readFragmentToken(hash)
  // Adjusting state while rendering, guarded so it settles after one extra render.
  if (incoming !== null && incoming !== held) setHeld(incoming)

  useEffect(() => {
    if (hash) navigate({ pathname, search, hash: '' }, { replace: true })
  }, [hash, pathname, search, navigate])

  return incoming ?? held
}
