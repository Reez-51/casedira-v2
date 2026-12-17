import { useEffect } from 'react'
import { Link } from 'react-router-dom'
import DataTable, { type Column } from '../../../component/DataTable'
import EmptyState from '../../../component/EmptyState'
import { ErrorState, LoadingState } from '../../../component/feedback/StateViews'
import PageHeader from '../../../component/PageHeader'
import Pagination from '../../../component/Pagination'
import Pill from '../../../component/Pill'
import { formatDateTime } from '../../../format'
import { STAFF_PAGE_SIZE, roleLabel, searchTerm } from '../../../forms/staff'
import { useResource } from '../../../hooks/useResource'
import { lastPage, shownRange } from '../../../pagination'
import { PATHS, staffUrl } from '../../../routes'
import type { StaffMember } from '../../../services/staff'
import { staffApi } from '../../../services/staffApi'
import { useCan } from '../../../state/useCan'
import { useUrlParams } from '../../../url'
import { linkButtonClass, textLinkClass } from './linkStyles'
import StaffFilters from './StaffFilters'
import { staffListParams } from './staffParams'
import StatusPills from './StatusPills'
import { useSearchDraft } from './useSearchDraft'

/*
 * `/staff`: the team. `GET /staff` (needs `view_staff`) is paged and filtered by the SERVER; this page
 * only follows it. Page, search, role and status live in the address bar, so a refresh or a shared
 * link shows the same list.
 */

/** A paralegal's focus areas (a retired one is marked); supervisors do not have any. */
function focusAreasOf(member: StaffMember) {
  if (member.role !== 'paralegal') return <span className="text-mute">Not applicable</span>
  if (member.focusAreas.length === 0) return <span className="text-mute">None yet</span>
  return (
    <ul className="flex flex-wrap gap-1.5">
      {member.focusAreas.map((area) => (
        <li key={area.id}>
          <Pill>{area.active ? area.name : `${area.name} (retired)`}</Pill>
        </li>
      ))}
    </ul>
  )
}

const COLUMNS: readonly Column<StaffMember>[] = [
  {
    key: 'name',
    header: 'Name',
    primary: true,
    cell: (m) => (
      <div className="min-w-0">
        <Link to={staffUrl(m.id)} className={`${textLinkClass} break-words`}>
          {m.fullName}
        </Link>
        {m.isDirector && <Pill className="ml-2">Director</Pill>}
        <div className="text-sm font-normal break-all text-mute">{m.email}</div>
      </div>
    ),
  },
  {
    key: 'role',
    header: 'Role',
    cell: (m) => (
      <>
        {roleLabel(m.role)}
        {m.title && <div className="text-sm break-words text-mute">{m.title}</div>}
      </>
    ),
  },
  { key: 'status', header: 'Status', cell: (m) => <StatusPills member={m} /> },
  { key: 'focus', header: 'Focus areas', cell: focusAreasOf },
  {
    key: 'seen',
    header: 'Last sign-in',
    cell: (m) =>
      m.lastSignInAt ? formatDateTime(m.lastSignInAt) : <span className="text-mute">{m.activated === false ? 'Not yet: invited' : 'Never'}</span>,
  },
]

export default function StaffListPage() {
  const can = useCan()
  const mayInvite = can({ any: ['onboard_paralegals', 'manage_supervisors'] })

  const [filters, setFilters] = useUrlParams(staffListParams)
  const { staffPage: page, staffQ, staffRole, staffStatus } = filters
  // What is actually sent: a term under 2 characters is not (the API refuses it with a 400).
  const q = searchTerm(staffQ)
  const [draft, setDraft] = useSearchDraft(staffQ, (value) => setFilters({ staffQ: value, staffPage: 1 }))

  const { data, error, loading, reload } = useResource(
    `staff-list:${JSON.stringify([page, q ?? '', staffRole, staffStatus])}`,
    (signal) => staffApi.list({ role: staffRole ?? undefined, status: staffStatus ?? undefined, q, page, limit: STAFF_PAGE_SIZE }, signal),
    { keepPrevious: true },
  )

  // A page past the end is a 200 with no rows: go to the real last page instead of showing "nobody".
  const pastTheEnd = !loading && !!data && data.staff.length === 0 && data.pagination.total > 0 && page > lastPage(data.pagination)
  const lastAvailable = data ? lastPage(data.pagination) : 1
  useEffect(() => {
    if (pastTheEnd) setFilters({ staffPage: lastAvailable }, { replace: true })
  }, [pastTheEnd, lastAvailable, setFilters])

  const filtered = q !== undefined || staffRole !== null || staffStatus !== null
  const clearFilters = () => setFilters({ staffQ: undefined, staffRole: undefined, staffStatus: undefined, staffPage: 1 })

  const actions = (
    <>
      <Link to={PATHS.staffHistory} className={linkButtonClass()}>
        Staff history
      </Link>
      {mayInvite && (
        <Link to={PATHS.staffInvite} className={linkButtonClass('primary')}>
          Invite staff
        </Link>
      )}
    </>
  )

  let body
  if (!data && loading) {
    body = <LoadingState label="Loading the team…" />
  } else if (!data) {
    body = <ErrorState message={error ?? 'The team could not be loaded.'} onRetry={reload} title="The team could not be loaded" />
  } else if (data.staff.length === 0 && !pastTheEnd) {
    body = filtered ? (
      <EmptyState>
        <p>Nobody matches these filters.</p>
        <button type="button" onClick={clearFilters} className={`mt-2 ${textLinkClass} underline`}>
          Clear the filters
        </button>
      </EmptyState>
    ) : (
      <EmptyState>
        <p>Nobody is on the team yet.</p>
        {mayInvite && <p className="mt-1 text-sm">Use “Invite staff” to add the first person.</p>}
      </EmptyState>
    )
  } else {
    const range = shownRange({ page: data.pagination.page, limit: data.pagination.limit }, data.staff.length)
    body = (
      <>
        {error && (
          <div className="mb-3">
            <ErrorState message={error} onRetry={reload} title="The list could not be refreshed" />
          </div>
        )}
        <p role="status" className="mb-2 text-sm text-mute">
          {data.pagination.total === 0 ? 'No people' : `Showing ${range.from}–${range.to} of ${data.pagination.total}`}
          {loading && ' · updating…'}
        </p>
        <DataTable caption="The team" columns={COLUMNS} rows={data.staff} rowKey={(m) => m.id} busy={loading} />
        <Pagination page={data.pagination.page} totalPages={data.pagination.total_pages} onChange={(next) => setFilters({ staffPage: next })} label="Team pages" />
      </>
    )
  }

  return (
    <>
      <PageHeader
        title="Staff"
        description="Everyone who works on CaseDira: paralegals and supervisors. Open a person to see or change their details and access."
        actions={actions}
      />
      <StaffFilters
        search={draft}
        onSearch={setDraft}
        values={{ role: staffRole, status: staffStatus }}
        onChange={(patch) =>
          setFilters({
            ...(patch.role !== undefined ? { staffRole: patch.role } : {}),
            ...(patch.status !== undefined ? { staffStatus: patch.status } : {}),
            staffPage: 1,
          })
        }
        onClear={() => {
          setDraft('')
          clearFilters()
        }}
        canClear={filtered || draft !== ''}
      />
      {body}
    </>
  )
}
