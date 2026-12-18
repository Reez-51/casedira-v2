import { useEffect } from 'react'

const BASE = 'CaseDira'

/** Sets the browser tab's title for the page (`About · CaseDira`) and puts the plain one back when the page goes. */
export function useDocumentTitle(title?: string) {
  useEffect(() => {
    document.title = title ? `${title} · ${BASE}` : BASE
    return () => {
      document.title = BASE
    }
  }, [title])
}
