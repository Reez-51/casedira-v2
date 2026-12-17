import { useEffect } from 'react'
import { lastPage } from '../../../pagination'

/**
 * A page past the end is a 200 with an empty list (`?taskPage=99`, or the last row of the last page
 * was just completed). Replace it with the real last page, without adding a history entry. Only acts
 * on an answer that has settled for the current page.
 */
export function useLastPageRedirect({
  page,
  settled,
  count,
  totalPages,
  goTo,
}: {
  page: number
  /** The list shown is the answer for `page` (not the previous page's, still on screen while loading). */
  settled: boolean
  count: number | undefined
  totalPages: number | undefined
  goTo: (page: number) => void
}) {
  useEffect(() => {
    if (!settled || count === undefined || totalPages === undefined) return
    const last = lastPage({ total_pages: totalPages })
    if (count === 0 && page > last) goTo(last)
  }, [page, settled, count, totalPages, goTo])
}
