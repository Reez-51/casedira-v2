import { useEffect } from 'react'
import { Link } from 'react-router-dom'
import DataTable, { type Column } from '../../../component/DataTable'
import EmptyState from '../../../component/EmptyState'
import { ErrorState, LoadingState } from '../../../component/feedback/StateViews'
import { Field } from '../../../component/form/Field'
import { inputClass } from '../../../component/form/fieldStyle'
import PageHeader from '../../../component/PageHeader'
import Pagination from '../../../component/Pagination'
import { formatDateTime } from '../../../format'
import { HISTORY_ACTIONS, STAFF_PAGE_SIZE, describeHistory, historyActionTitle } from '../../../forms/staff'
import { useResource } from '../../../hooks/useResource'
import { lastPage, shownRange } from '../../../pagination'
import { PATHS, staffUrl } from '../../../routes'
import type { HistoryEntry, PersonRef } from '../../../services/staff'
import { staffApi } from '../../../services/staffApi'
import { useUrlParams } from '../../../url'
import { linkButtonClass, textLinkClass } from './linkStyles'
import { staffHistoryParams } from './staffParams'

/*
 * `/staff/history`: who changed whom, and when (`GET /staff/history`, needs `view_staff`). The trail is
 * written by the database itself, so nobody can edit or delete a line. Newest first. The server
 * pages and filters it: this page follows. `?histTarget=` / `?histActor=` come from a link on a
 * person's page ("everything that happened to them" / "everything they did").
 */

function Person({ person, fallback }: { person: PersonRef | null; fallback: string }) {
  if (!person) return <span className="text-mute">{fallback}</span>
  return (
    <Link to={staffUrl(person.id)} className={`${textLinkClass} break-words`}>
      {person.fullName}
    </Link>
  )
}

const COLUMNS: readonly Column<HistoryEntry>[] = [
  {
    key: 'change',
    header: 'Change',
    primary: true,
    cell: (entry) => {
      const text = describeHistory(entry.action, entry.details)
      return (
        <div className="min-w-0">
          <div className="font-semibold">{text.title}</div>
          {text.lines.map((line) => (
            <div key={line} className="text-sm font-normal break-words text-mute">
              {line}
            </div>
          ))}
        </div>
      )
    },
  },
  { key: 'to', header: 'To whom', cell: (entry) => <Person person={entry.target} fallback="Unknown person" /> },
  { key: 'by', header: 'Done by', cell: (entry) => <Person person={entry.actor} fallback="The technical team or the server" /> },
  { key: 'when', header: 'When', className: 'whitespace-nowrap', cell: (entry) => formatDateTime(entry.createdAt) },
]

/** A person's name, read from the rows on screen (the filter only knows an id). */
function nameFromRows(rows: readonly HistoryEntry[], id: string, side: 'actor' | 'target'): string | null {
  for (const row of rows) {
    const person = row[side]
    if (person?.id === id) return person.fullName
  }
  return null
}

export default function StaffHistoryPage() {
  const [filters, setFilters] = useUrlParams(staffHistoryParams)
  const { histPage: page, histAction, histTarget, histActor } = filters

  const { data, error, loading, reload } = useResource(
    `staff-history:${JSON.stringify([page, histAction, histTarget, histActor])}`,
    (signal) =>
      staffApi.history({ action: histAction ?? undefined, targetId: histTarget ?? undefined, actorId: histActor ?? undefined, page, limit: STAFF_PAGE_SIZE }, signal),
    { keepPrevious: true },
  )

  // A page past the end is a 200 with no rows: go to the real last page.
  const pastTheEnd = !loading && !!data && data.history.length === 0 && data.pagination.total > 0 && page > lastPage(data.pagination)
  const lastAvailable = data ? lastPage(data.pagination) : 1
  useEffect(() => {
    if (pastTheEnd) setFilters({ histPage: lastAvailable }, { replace: true })
  }, [pastTheEnd, lastAvailable, setFilters])

  const filtered = histAction !== null || histTarget !== null || histActor !== null
  const rows = data?.history ?? []

  const chips = (
    <>
      {histTarget && (
        <FilterChip
          label={`Only what happened to ${nameFromRows(rows, histTarget, 'target') ?? 'one person'}`}
          onRemove={() => setFilters({ histTarget: undefined, histPage: 1 })}
        />
      )}
      {histActor && (
        <FilterChip
          label={`Only what ${nameFromRows(rows, histActor, 'actor') ?? 'one person'} did`}
          onRemove={() => setFilters({ histActor: undefined, histPage: 1 })}
        />
      )}
    </>
  )

  let body
  if (!data && loading) {
    body = <LoadingState label="Loading the history…" />
  } else if (!data) {
    body = <ErrorState message={error ?? 'The history could not be loaded.'} onRetry={reload} title="The history could not be loaded" />
  } else if (data.history.length === 0 && !pastTheEnd) {
    body = filtered ? (
      <EmptyState>
        <p>Nothing in the history matches these filters.</p>
        <button type="button" onClick={() => setFilters({ histAction: undefined, histTarget: undefined, histActor: undefined, histPage: 1 })} className={`mt-2 ${textLinkClass} underline`}>
          Show everything
        </button>
      </EmptyState>
    ) : (
      <EmptyState>Nothing has been recorded yet. Changes to people (their status, role, permissions, name or title) appear here.</EmptyState>
    )
  } else {
    const range = shownRange({ page: data.pagination.page, limit: data.pagination.limit }, data.history.length)
    body = (
      <>
        {error && (
          <div className="mb-3">
            <ErrorState message={error} onRetry={reload} title="The history could not be refreshed" />
          </div>
        )}
        <p role="status" className="mb-2 text-sm text-mute">
          {data.pagination.total === 0 ? 'No entries' : `Showing ${range.from}–${range.to} of ${data.pagination.total}`}
          {loading && ' · updating…'}
        </p>
        <DataTable caption="Changes to staff accounts, newest first" columns={COLUMNS} rows={data.history} rowKey={(entry) => entry.id} busy={loading} />
        <Pagination page={data.pagination.page} totalPages={data.pagination.total_pages} onChange={(next) => setFilters({ histPage: next })} label="History pages" />
      </>
    )
  }

  return (
    <>
      <PageHeader
        title="Staff history"
        description="Who changed whom, newest first. It is written by the system itself, so nobody can edit or delete a line. A promotion appears as several lines at the same time."
        actions={
          <Link to={PATHS.staff} className={linkButtonClass()}>
            Back to staff
          </Link>
        }
      />

      <div className="mb-4 flex flex-wrap items-end gap-3">
        <div className="w-full max-w-[320px] phone:max-w-none">
          <Field id="history-action" label="Kind of change">
            <select
              id="history-action"
              value={histAction ?? ''}
              onChange={(event) => {
                const next = HISTORY_ACTIONS.find((action) => action === event.target.value) ?? null
                setFilters({ histAction: next, histPage: 1 })
              }}
              className={inputClass(false)}
            >
              <option value="">All changes</option>
              {HISTORY_ACTIONS.map((action) => (
                <option key={action} value={action}>
                  {historyActionTitle(action)}
                </option>
              ))}
            </select>
          </Field>
        </div>
        {chips}
      </div>

      {body}
    </>
  )
}

function FilterChip({ label, onRemove }: { label: string; onRemove: () => void }) {
  return (
    <span className="inline-flex max-w-full items-center gap-2 rounded-full border border-line bg-soft py-1 pr-1 pl-3 text-sm">
      <span className="min-w-0 break-words">{label}</span>
      <button type="button" onClick={onRemove} className="rounded-full px-2.5 py-1 text-xs font-semibold hover:bg-surface" aria-label={`Remove filter: ${label}`}>
        Remove
      </button>
    </span>
  )
}
