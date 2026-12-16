import { useEffect, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { readFragmentToken } from '../fragmentToken'

/**
 * For the pages an emailed link opens (`/reset-password#token=...`, `/accept-invite#token=...`):
 * returns the one-time token and removes the #fragment from the address bar, as the API
 * documentation asks, so the token doesn't sit in the URL, the history or a screenshot.
 *
 * The token is captured once, on the first render, so clearing the address bar can't lose it.
 */
export function useFragmentToken(): string | null {
  const { pathname, search, hash } = useLocation()
  const navigate = useNavigate()
  const [token] = useState(() => readFragmentToken(window.location.hash))

  useEffect(() => {
    if (hash) navigate({ pathname, search, hash: '' }, { replace: true })
  }, [hash, pathname, search, navigate])

  return token
}
