import { useEffect, useRef, useState } from 'react'
import { userMessage } from '../http'

export interface Resource<T> {
  /** The last answer for this `key` (or, with `keepPrevious`, for the previous key while the next loads). */
  data: T | undefined
  /** A sentence for the person, when the latest request failed. `data` may still hold an older answer. */
  error: string | null
  /** A request is in flight (the first one, a new `key`, or a `reload()`). */
  loading: boolean
  /** Ask again with the same key (after saving something, or "Try again"). */
  reload: () => void
}

/**
 * Load something from the API for a screen, safely.
 *
 *   const { data, error, loading, reload } = useResource(`case:${id}`, (signal) => casesApi.get(id, signal))
 *
 * - `key` names the request. When it changes (another page, another search, another id) the screen
 *   loads again and the old request is cancelled, so a slow reply for an OLD key can never overwrite
 *   a newer one. Include everything the request depends on in the key.
 * - `load` gets an AbortSignal; pass it to the service call.
 * - While a new key loads, `data` is `undefined` (so a screen never shows case A under case B's title)
 *   unless `keepPrevious` is set: use that for paged lists, which dim the old page instead.
 * - `reload()` keeps showing the current data while it asks again.
 */
export function useResource<T>(
  key: string,
  load: (signal: AbortSignal) => Promise<T>,
  options: { keepPrevious?: boolean } = {},
): Resource<T> {
  const [reloads, setReloads] = useState(0)
  const [settled, setSettled] = useState<{ key: string; token: string; data?: T; error: string | null }>({
    key: '',
    token: '',
    error: null,
  })

  // The latest `load` without making it a dependency (callers pass a new arrow every render).
  const loadRef = useRef(load)
  useEffect(() => {
    loadRef.current = load
  })

  const token = `${key}#${reloads}`

  useEffect(() => {
    const controller = new AbortController()
    loadRef.current(controller.signal).then(
      (data) => setSettled({ key, token, data, error: null }),
      (error: unknown) => {
        if (controller.signal.aborted) return
        setSettled((prev) => ({ key, token, data: prev.key === key ? prev.data : undefined, error: userMessage(error, 'This could not be loaded. Try again.') }))
      },
    )
    return () => controller.abort()
  }, [key, token])

  const sameKey = settled.key === key
  return {
    data: sameKey || options.keepPrevious ? settled.data : undefined,
    error: settled.token === token ? settled.error : null,
    loading: settled.token !== token,
    reload: () => setReloads((n) => n + 1),
  }
}
