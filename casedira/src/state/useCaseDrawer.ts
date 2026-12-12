import { useCallback } from 'react'
import { useSearchParams } from 'react-router-dom'

/** The open case lives in the URL (?case=NM-101) so it can be linked to and survives a refresh. */
export function useCaseDrawer() {
  const [params, setParams] = useSearchParams()
  const caseId = params.get('case')

  const open = useCallback(
    (id: string) => setParams({ case: id }, { replace: true }),
    [setParams],
  )

  const close = useCallback(
    () =>
      setParams(
        (prev) => {
          const next = new URLSearchParams(prev)
          next.delete('case')
          return next
        },
        { replace: true },
      ),
    [setParams],
  )

  return { caseId, open, close }
}
