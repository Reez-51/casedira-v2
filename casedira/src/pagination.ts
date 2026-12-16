/**
 * Pure helpers for showing a page that the SERVER already cut. Nothing here slices a list: the
 * backend decides what is on each page and how many pages exist (`Pagination` in `api.ts`), and
 * these functions only describe that for the UI. No imports, so the unit tests can run it as is.
 */

/** The last page that can exist. An empty result still has one (empty) page. */
export function lastPage(pagination: { total_pages: number }): number {
  return Math.max(1, pagination.total_pages)
}

/**
 * "Showing 13–24": the 1-based position of the first and last case on this page.
 * `count` is how many cases the server actually returned, so a short last page is exact.
 */
export function shownRange(
  { page, limit }: { page: number; limit: number },
  count: number,
): { from: number; to: number } {
  if (count <= 0) return { from: 0, to: 0 }
  const from = (page - 1) * limit + 1
  return { from, to: from + count - 1 }
}

/**
 * The page buttons to draw: always the first and last page plus a window around the current
 * one. `null` is a gap ("…"). A gap that would hide a single page shows that page instead.
 *
 *   pageItems(5, 10) -> [1, null, 4, 5, 6, null, 10]
 *   pageItems(2, 5)  -> [1, 2, 3, 4, 5]
 */
export function pageItems(page: number, totalPages: number, siblings = 1): Array<number | null> {
  if (!Number.isFinite(totalPages) || totalPages < 1) return []
  const last = Math.trunc(totalPages)
  const current = Math.min(Math.max(1, Math.trunc(page) || 1), last)

  const wanted = new Set([1, last])
  for (let p = current - siblings; p <= current + siblings; p++) {
    if (p >= 1 && p <= last) wanted.add(p)
  }

  const sorted = [...wanted].sort((a, b) => a - b)
  const items: Array<number | null> = []
  sorted.forEach((p, i) => {
    const before = sorted[i - 1]
    if (before !== undefined) {
      if (p - before === 2) items.push(before + 1)
      else if (p - before > 2) items.push(null)
    }
    items.push(p)
  })
  return items
}
