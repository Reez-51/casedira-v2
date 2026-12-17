import type { ReactNode } from 'react'

export interface Column<T> {
  key: string
  /** The column heading; on a phone it is the small label above the value. */
  header: string
  cell: (row: T) => ReactNode
  /** On a phone the card is titled with this column (use it for the name / link). One per table. */
  primary?: boolean
  /** Extra classes for the cell on a desktop table (e.g. `w-32`, `text-right`). */
  className?: string
}

/**
 * A table on desktop and tablet; on a phone each row becomes a card (the `phone:` breakpoint, 860px),
 * so nothing needs sideways scrolling. Give every row a real link/button in the `primary` column.
 * `empty` is what to show when there are no rows (use <EmptyState>).
 */
export default function DataTable<T>({
  caption,
  columns,
  rows,
  rowKey,
  empty,
  busy = false,
}: {
  /** What the table is, for screen readers (and shown to nobody). */
  caption: string
  columns: readonly Column<T>[]
  rows: readonly T[]
  rowKey: (row: T) => string
  empty?: ReactNode
  /** Dim the rows while a new page is loading (the old page stays on screen). */
  busy?: boolean
}) {
  if (rows.length === 0 && empty) return <>{empty}</>

  const primary = columns.find((c) => c.primary) ?? columns[0]
  const rest = columns.filter((c) => c !== primary)

  return (
    <div aria-busy={busy} className={busy ? 'opacity-60 transition-opacity' : 'transition-opacity'}>
      <div className="overflow-x-auto rounded-[16px] border border-line bg-surface phone:hidden">
        <table className="w-full border-collapse text-left text-sm">
          <caption className="sr-only">{caption}</caption>
          <thead>
            <tr className="border-b border-line text-xs tracking-wide text-mute uppercase">
              {columns.map((c) => (
                <th key={c.key} scope="col" className={`px-4 py-3 font-medium ${c.className ?? ''}`}>
                  {c.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={rowKey(row)} className="border-b border-line last:border-b-0 hover:bg-soft/60">
                {columns.map((c) => (
                  <td key={c.key} className={`px-4 py-3 align-top ${c.className ?? ''}`}>
                    {c.cell(row)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <ul aria-label={caption} className="hidden space-y-2.5 phone:block">
        {rows.map((row) => (
          <li key={rowKey(row)} className="rounded-[14px] border border-line bg-surface p-3.5">
            <div className="font-medium break-words">{primary.cell(row)}</div>
            <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
              {rest.map((c) => (
                <div key={c.key} className="contents">
                  <dt className="text-mute">{c.header}</dt>
                  <dd className="min-w-0 break-words">{c.cell(row)}</dd>
                </div>
              ))}
            </dl>
          </li>
        ))}
      </ul>
    </div>
  )
}
