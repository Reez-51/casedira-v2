import { useEffect, useMemo, useRef } from 'react'
import { Link, useLocation } from 'react-router-dom'
import Button from '../../../component/Button'
import DataTable, { type Column } from '../../../component/DataTable'
import EmptyState from '../../../component/EmptyState'
import { ErrorState, LoadingState } from '../../../component/feedback/StateViews'
import PageHeader from '../../../component/PageHeader'
import Pagination from '../../../component/Pagination'
import Pill from '../../../component/Pill'
import { hasApplicationFilters, toApplicationQuery, type ApplicationFilters } from '../../../forms/applications'
import { formatDate } from '../../../format'
import { useResource } from '../../../hooks/useResource'
import { lastPage, shownRange } from '../../../pagination'
import { applicationUrl } from '../../../routes'
import { APPLICATION_STATUSES, type ApplicationSummary } from '../../../services/applications'
import { applicationsApi } from '../../../services/applicationsApi'
import { useUrlParams } from '../../../url'
import {
  APPLICATION_STATUS_LABELS,
  AVAILABILITY_LABELS,
  QUALIFICATION_LABELS,
  applicationStatusTone,
  countryName,
  labelOf,
  placeText,
} from '../inbox/display'
import { FilterSelect, SearchBox } from '../inbox/ListControls'
import { useDebouncedSearch } from '../inbox/useDebouncedSearch'
import { applicationListParams, toFilters, toPatch } from './applicationListParams'

/**
 * `/applications`: the paralegal applications (`GET /applications`, newest first). The page, the stage
 * filter and the search live in the URL. The server cuts and filters the page: nothing here re-slices it.
 */
export default function ApplicationsPage() {
  const [values, setValues] = useUrlParams(applicationListParams)
  const filters = useMemo(() => toFilters(values), [values])
  const location = useLocation()
  const top = useRef<HTMLElement>(null)

  // Any filter or search change goes back to page 1 in the same update (one URL change, one request).
  const change = (patch: Partial<ApplicationFilters>) => setValues(toPatch({ ...patch, page: undefined }))
  const [searchText, setSearchText, clearSearch] = useDebouncedSearch(filters.q, (q) => change({ q }))

  const query = useMemo(() => toApplicationQuery(filters), [filters])
  const { data, error, loading, reload } = useResource(
    `applications:${JSON.stringify(query)}`,
    (signal) => applicationsApi.list(query, signal),
    { keepPrevious: true },
  )

  // A page past the end (an old link, or the list shrank) is replaced with the real last page.
  const page = filters.page
  useEffect(() => {
    if (!data || loading || error) return
    const last = lastPage(data.pagination)
    if (page > last) setValues(toPatch({ page: last }), { replace: true })
  }, [data, loading, error, page, setValues])

  const filtering = hasApplicationFilters(filters)
  const clearFilters = () => {
    clearSearch()
    change({ status: null, q: '' })
  }

  // The detail page's "Back" returns to exactly this view (page and filters).
  const here = location.pathname + location.search
  const columns: Column<ApplicationSummary>[] = [
    {
      key: 'applicant',
      header: 'Applicant',
      primary: true,
      cell: (r) => (
        <>
          <Link to={applicationUrl(r.id)} state={{ from: here }} className="font-semibold text-brand underline-offset-2 hover:underline">
            {r.full_name || 'Unnamed applicant'}
          </Link>
          <span className="mt-0.5 block text-xs font-normal text-mute">{r.reference}</span>
        </>
      ),
    },
    {
      key: 'contact',
      header: 'Contact',
      cell: (r) => (
        <>
          {r.email || '—'}
          {r.phone && <span className="block text-xs text-mute">{r.phone}</span>}
        </>
      ),
    },
    { key: 'where', header: 'Where', cell: (r) => placeText(r.state, countryName(r.country)) || '—' },
    {
      key: 'qualification',
      header: 'Qualification',
      cell: (r) => (
        <>
          {labelOf(QUALIFICATION_LABELS, r.legal_qualification)}
          <span className="block text-xs text-mute">
            {r.years_of_experience} {r.years_of_experience === 1 ? 'year' : 'years'} of experience
          </span>
        </>
      ),
    },
    { key: 'availability', header: 'Availability', cell: (r) => labelOf(AVAILABILITY_LABELS, r.availability) },
    {
      key: 'areas',
      header: 'Focus areas',
      cell: (r) => (r.focus_areas.length > 0 ? r.focus_areas.map((a) => a.name + (a.active ? '' : ' (retired)')).join(', ') : '—'),
    },
    {
      key: 'stage',
      header: 'Stage',
      cell: (r) => (
        <span className="flex flex-wrap gap-1">
          <Pill tone={applicationStatusTone(r.status)}>{labelOf(APPLICATION_STATUS_LABELS, r.status)}</Pill>
          {r.invited_profile_id && <Pill tone="ok">Invited</Pill>}
        </span>
      ),
    },
    { key: 'received', header: 'Received', cell: (r) => formatDate(r.created_at) },
  ]

  const shown = data ? shownRange(data.pagination, data.applications.length) : null

  return (
    <>
      <PageHeader
        title="Applications"
        description="People who applied to become paralegals, newest first. Open one to read it, move it through review, and invite an accepted applicant."
      />

      <form role="search" aria-label="Filter applications" onSubmit={(e) => e.preventDefault()} className="mb-4 space-y-3.5 rounded-[16px] border border-line bg-surface p-4">
        <SearchBox
          id="applications-search"
          label="Search"
          hint="Name, email or reference. At least 2 characters."
          value={searchText}
          onChange={setSearchText}
        />
        <div className="max-w-xs">
          <FilterSelect
            id="applications-status"
            label="Stage"
            value={filters.status ?? ''}
            onChange={(v) => change({ status: v || null })}
            options={[{ value: '', label: 'Any stage' }, ...APPLICATION_STATUSES.map((s) => ({ value: s, label: labelOf(APPLICATION_STATUS_LABELS, s) }))]}
          />
        </div>
        {filtering && (
          <Button onClick={clearFilters} className="min-h-9">
            Clear filters
          </Button>
        )}
      </form>

      <section ref={top} aria-label="Results" className="scroll-mt-4">
        {error ? (
          <ErrorState title="The applications could not be loaded" message={error} onRetry={reload} />
        ) : !data ? (
          <LoadingState label="Loading applications…" />
        ) : (
          <>
            <p role="status" className="mb-2.5 text-sm text-mute">
              {data.pagination.total === 0
                ? '0 applications'
                : shown && shown.to > 0
                  ? `Showing ${shown.from}–${shown.to} of ${data.pagination.total}`
                  : `${data.pagination.total} applications`}
            </p>
            <DataTable
              caption="Paralegal applications"
              columns={columns}
              rows={data.applications}
              rowKey={(r) => r.id}
              busy={loading}
              empty={
                filtering ? (
                  <EmptyState>
                    <p>No applications match these filters.</p>
                    <Button className="mt-3" onClick={clearFilters}>
                      Clear filters
                    </Button>
                  </EmptyState>
                ) : (
                  <EmptyState>No applications yet. When someone applies to become a paralegal, it will appear here.</EmptyState>
                )
              }
            />
            <Pagination
              label="Application pages"
              page={data.pagination.page}
              totalPages={data.pagination.total_pages}
              onChange={(next) => {
                setValues(toPatch({ page: next }))
                top.current?.scrollIntoView({ block: 'start' })
              }}
            />
          </>
        )}
      </section>
    </>
  )
}
