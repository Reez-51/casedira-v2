import { useEffect, useRef, useState } from 'react'

/**
 * A search box that keeps its own text while the person types and writes it to the URL 300 ms after
 * they stop (the server is asked once per pause, not once per key). The box also follows the URL when
 * the URL changes by itself: Back, an opened link, "Clear filters".
 *
 *   const [text, setText, clear] = useDebouncedSearch(filters.q, (q) => setFilters({ q, page: undefined }))
 */
export function useDebouncedSearch(urlValue: string, commit: (value: string) => void, delayMs = 300) {
  const [draft, setDraft] = useState(urlValue)
  // The URL value we last looked at, and the last value WE wrote to it. The router applies a URL change
  // a moment after `commit`, so a key typed in between must not be overwritten by our own old value.
  const [seen, setSeen] = useState(urlValue)
  const [committed, setCommitted] = useState(urlValue)

  // The URL changed on its own: show it. (Adjusting state during render is React's way to do this
  // without an effect; it runs again at once with the new values.)
  if (urlValue !== seen) {
    setSeen(urlValue)
    if (urlValue !== committed) {
      setDraft(urlValue)
      setCommitted(urlValue)
    }
  }

  // The latest `commit` without restarting the timer on every render (callers pass a new arrow each time).
  const commitRef = useRef(commit)
  useEffect(() => {
    commitRef.current = commit
  })

  useEffect(() => {
    if (draft === urlValue) return
    const timer = setTimeout(() => {
      setCommitted(draft)
      commitRef.current(draft)
    }, delayMs)
    return () => clearTimeout(timer)
  }, [draft, urlValue, delayMs])

  /** Empty the box now (the caller clears the URL itself). */
  const clear = () => setDraft('')

  return [draft, setDraft, clear] as const
}
