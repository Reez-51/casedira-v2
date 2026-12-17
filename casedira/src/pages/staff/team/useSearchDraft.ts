import { useEffect, useRef, useState } from 'react'

/**
 * What a search box shows while the person types, and the moment it is handed on. `committed` is the
 * value kept in the address bar; `commit` is called 300 ms after typing stops (so the list is not
 * asked for on every keystroke). If the address changes some other way (the Back button, a link), the
 * box follows it.
 */
export function useSearchDraft(committed: string, commit: (value: string) => void, delayMs = 300) {
  const [draft, setDraft] = useState(committed)
  const [seen, setSeen] = useState(committed)
  // The last value THIS box put in the address bar: when it comes back as `committed` it is our own
  // echo, and the box must not be rewritten (the person may have typed another letter meanwhile).
  const [sent, setSent] = useState<string | null>(null)

  // The address bar changed: if it was not us, show it. (Setting state while rendering is the supported
  // way to derive state from a changed prop; it is guarded, so it settles in one extra pass.)
  if (committed !== seen) {
    setSeen(committed)
    if (committed !== sent) {
      setDraft(committed)
      setSent(null)
    }
  }

  const latestCommit = useRef(commit)
  useEffect(() => {
    latestCommit.current = commit
  })

  useEffect(() => {
    if (draft === committed) return
    const timer = setTimeout(() => {
      setSent(draft)
      latestCommit.current(draft)
    }, delayMs)
    return () => clearTimeout(timer)
  }, [draft, committed, delayMs])

  return [draft, setDraft] as const
}
