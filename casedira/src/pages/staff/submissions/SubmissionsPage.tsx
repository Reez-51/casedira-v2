import { useEffect, useMemo, useRef } from 'react'
import { Link, useLocation } from 'react-router-dom'
import Button from '../../../component/Button'
import DataTable, { type Column } from '../../../component/DataTable'
import EmptyState from '../../../component/EmptyState'
import { ErrorState, LoadingState } from '../../../component/feedback/StateViews'
import PageHeader from '../../../component/PageHeader'
import Pagination from '../../../component/Pagination'
import Pill from '../../../component/Pill'
import { hasSubmissionFilters, toSubmissionQuery, type SubmissionFilters } from '../../../forms/submissions'
import { formatDate } from '../../../format'
import { useResource } from '../../../hooks/useResource'
import { lastPage, shownRange } from '../../../pagination'
import { submissionUrl } from '../../../routes'
import type { SubmissionSummary } from '../../../services/submissions'
import { submissionsApi } from '../../../services/submissionsApi'
import { useApp } from '../../../state/AppContext'
import { useUrlParams } from '../../../url'
import {
  CONFLICT_CHECK_LABELS,
  SUBMISSION_STATUS_LABELS,
  SUBMITTER_TYPE_LABELS,
  conflictTone,
  labelOf,
  submissionStatusTone,
} from '../inbox/display'
import { useDebouncedSearch } from '../inbox/useDebouncedSearch'
import SubmissionFilterBar from './SubmissionFilterBar'
import { submissionListParams, toFilters, toPatch } from './submissionListParams'

/**
 * `/submissions`: the inbox of case submissions (`GET /submissions`). The page, the filters and the search
 * live in the URL. The server cuts, filters and sorts the page: nothing here re-slices or re-orders it.
 */
export default function SubmissionsPage() {
  const [values, setValues] = useUrlParams(submissionListParams)
  const filters = useMemo(() => toFilters(values), [values])
  const { focusAreas } = useApp()
  const location = useLocation()
  const top = useRef<HTMLElement>(null)

  // Any filter or search change goes back to page 1 in the same update (one URL change, one request).
  const change = (patch: Partial<SubmissionFilters>) => setValues(toPatch({ ...patch, page: undefined }))
  const [searchText, setSearchText, clearSearch] = useDebouncedSearch(filters.q, (q) => change({ q }))

  const query = useMemo(() => toSubmissionQuery(filters), [filters])
  const { data, error, loading, reload } = useResource(
    `submissions:${JSON.stringify(query)}`,
    (signal) => submissionsApi.list(query, signal),
    { keepPrevious: true },
  )

  // A page past the end (an old link, or the list shrank) is replaced with the real last page.
  const page = filters.page
  useEffect(() => {
    if (!data || loading || error) return
    const last = lastPage(data.pagination)
    if (page > last) setValues(toPatch({ page: last }), { replace: true })
  }, [data, loading, error, page, setValues])

  const filtering = hasSubmissionFilters(filters)
  const clearFilters = () => {
    clearSearch()
    change({ status: null, check: null, urgent: null, safety: null, area: null, q: '' })
  }

  // The detail page's "Back" returns to exactly this view (page and filters).
  const here = location.pathname + location.search
  const columns: Column<SubmissionSummary>[] = [
    {
      key: 'submission',
      header: 'Submission',
      primary: true,
      cell: (r) => (
        <>
          <Link to={submissionUrl(r.id)} state={{ from: here }} className="font-semibold text-brand underline-offset-2 hover:underline">
            {r.title || 'Untitled submission'}
          </Link>
          <span className="mt-0.5 block text-xs font-normal text-mute">{r.reference}</span>
        </>
      ),
    },
    {
      key: 'from',
      header: 'From',
      cell: (r) => (
        <>
          {r.submitter_name || '—'}
          {r.organization_name && <span className="block text-xs text-mute">{r.organization_name}</span>}
          <span className="block text-xs text-mute">{labelOf(SUBMITTER_TYPE_LABELS, r.submitter_type)}</span>
        </>
      ),
    },
    { key: 'area', header: 'Focus area', cell: (r) => (r.focus_area ? r.focus_area.name + (r.focus_area.active ? '' : ' (retired)') : 'Not sure yet') },
    {
      key: 'flags',
      header: 'Flags',
      cell: (r) =>
        r.safety_concern || r.is_urgent ? (
          <span className="flex flex-wrap gap-1">
            {r.safety_concern && <Pill tone="b">Safety concern</Pill>}
            {r.is_urgent && <Pill tone="b">Urgent</Pill>}
          </span>
        ) : (
          '—'
        ),
    },
    { key: 'stage', header: 'Stage', cell: (r) => <Pill tone={submissionStatusTone(r.status)}>{labelOf(SUBMISSION_STATUS_LABELS, r.status)}</Pill> },
    {
      key: 'check',
      header: 'Conflict check',
      cell: (r) => <Pill tone={conflictTone(r.conflict_check)}>{labelOf(CONFLICT_CHECK_LABELS, r.conflict_check)}</Pill>,
    },
    { key: 'deadline', header: 'Deadline', cell: (r) => formatDate(r.deadline_date) },
    { key: 'received', header: 'Received', cell: (r) => formatDate(r.created_at) },
  ]

  const shown = data ? shownRange(data.pagination, data.submissions.length) : null

  return (
    <>
      <PageHeader
        title="Submissions"
        description="Requests for help sent through the public form. Open one to review it, record the conflict check, and accept, decline or turn it into a case."
      />

      <SubmissionFilterBar
        filters={filters}
        focusAreas={focusAreas}
        searchText={searchText}
        onSearchText={setSearchText}
        onChange={change}
        onClear={clearFilters}
        filtering={filtering}
      />

      <section ref={top} aria-label="Results" className="scroll-mt-4">
        {error ? (
          <ErrorState title="The submissions could not be loaded" message={error} onRetry={reload} />
        ) : !data ? (
          <LoadingState label="Loading submissions…" />
        ) : (
          <>
            <p role="status" className="mb-2.5 text-sm text-mute">
              {data.pagination.total === 0
                ? '0 submissions'
                : shown && shown.to > 0
                  ? `Showing ${shown.from}–${shown.to} of ${data.pagination.total}`
                  : `${data.pagination.total} submissions`}
            </p>
            <DataTable
              caption="Case submissions"
              columns={columns}
              rows={data.submissions}
              rowKey={(r) => r.id}
              busy={loading}
              empty={
                filtering ? (
                  <EmptyState>
                    <p>No submissions match these filters.</p>
                    <Button className="mt-3" onClick={clearFilters}>
                      Clear filters
                    </Button>
                  </EmptyState>
                ) : (
                  <EmptyState>No submissions yet. When someone sends a request through the public form, it will appear here.</EmptyState>
                )
              }
            />
            <Pagination
              label="Submission pages"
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
