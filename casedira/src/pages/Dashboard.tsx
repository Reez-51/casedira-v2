
import { useRef, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { assistant } from '../ai/assistant'
import AiAssistantCard from '../component/ai/AiAssistantCard'
import Avatar from '../component/Avatar'
import EmptyState from '../component/EmptyState'
import Pagination from '../component/Pagination'
import Pill from '../component/Pill'
import { shownRange } from '../pagination'
import { PATHS } from '../routes'
import { useApp } from '../state/AppContext'
import { MIN_SEARCH_LENGTH } from '../state/caseListParams'
import { useCan } from '../state/useCan'
import { useCaseDrawer } from '../state/useCaseDrawer'
import { initials } from '../utils'

function SectionHeading({ children }: { children: ReactNode }) {
  return (
    <h2 className="mt-[30px] mb-3.5 flex items-center text-[25px]">
      {children}
    </h2>
  )
}

function formatDate(value?: string | null) {
  if (!value) return 'Not set'

  // Avoid timezone shifts when the backend supplies YYYY-MM-DD.
  const parts = value.split('-')
  if (parts.length === 3) {
    const date = new Date(
      Number(parts[0]),
      Number(parts[1]) - 1,
      Number(parts[2]),
    )
    return date.toLocaleDateString()
  }

  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? 'Not set' : date.toLocaleDateString()
}

export default function Dashboard() {
  const {
    cases,
    pagination,
    overview,
    focusAreas,
    loading,
    fetching,
    setPage,
    cat,
    setCat,
    q,
  } = useApp()

  const can = useCan()
  const { open } = useCaseDrawer()
  const caseloadRef = useRef<HTMLElement>(null)

  // `cases` is ONE page, already searched, filtered and sorted (safety, then urgent first) by
  // the server. Nothing here re-filters or re-sorts it, or the pages and totals would be wrong.
  const rows = cases
  const filtering = q.trim().length >= MIN_SEARCH_LENGTH || cat !== 'All'

  const categories = [{ id: 'All', name: 'All' }, ...focusAreas]

  // Totals for the whole caseload, not just the page on screen.
  const urgentCases = overview?.urgent ?? 0
  const safetyCases = overview?.safety ?? 0
  const hasCases = (overview?.total ?? pagination?.total ?? 0) > 0

  const { from, to } = pagination
    ? shownRange(pagination, rows.length)
    : { from: 0, to: 0 }

  const goToPage = (page: number) => {
    setPage(page)
    // The new page is long; start at its top rather than leaving the reader at the bottom.
    caseloadRef.current?.scrollIntoView({ block: 'start' })
  }

  if (loading) {
    const shimmer =
      'mb-3.5 animate-shimmer rounded-[18px] bg-linear-to-r from-line via-soft to-line bg-[length:200%_100%]'

    return (
      <>
        <div className={`${shimmer} h-[120px]`} />
        <div className={`${shimmer} h-[300px]`} />
      </>
    )
  }

  return (
    <>
      <div className="mt-[26px] mb-5 flex items-center">
        <div>
          <h1 className="text-[34px] phone:text-[26px]">Dashboard</h1>
          <p className="mt-1 text-sm text-mute">
            Overview of cases available to your account.
          </p>
        </div>

        {/* Opening a case needs create_cases and view_all_cases (POST /cases): without both, there is no button. */}
        {can({ all: ['create_cases', 'view_all_cases'] }) && (
          <Link
            to={PATHS.newCase}
            className="ml-auto rounded-[14px] border border-primary bg-primary px-5 py-3 font-semibold text-white hover:bg-primary-2"
          >
            New case
          </Link>
        )}
      </div>

      <section className="grid grid-cols-2 gap-3 md:grid-cols-5">
        {[
          { label: 'All cases', value: overview?.total },
          { label: 'Open', value: overview?.open },
          { label: 'On hold', value: overview?.onHold },
          { label: 'Closed', value: overview?.closed },
          { label: 'Urgent', value: overview?.urgent },
        ].map((item) => (
          <div
            key={item.label}
            className="rounded-[16px] border border-line bg-surface p-4"
          >
            <p className="text-sm text-mute">{item.label}</p>
            <p className="mt-2 text-[30px] font-semibold tabular-nums">
              {item.value ?? '—'}
            </p>
          </div>
        ))}
      </section>

      {safetyCases > 0 && (
        <div className="mt-4 rounded-[14px] border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-800">
          <strong>{safetyCases} case{safetyCases !== 1 ? 's' : ''}</strong>{' '}
          currently flagged with a safety concern. Please review them according
          to your organisation's safeguarding procedures.
        </div>
      )}

      <section className="mt-5 rounded-[20px] bg-hero p-6 text-white">
        <h2 className="text-[26px]">
          {urgentCases > 0
            ? `${urgentCases} urgent case${urgentCases !== 1 ? 's' : ''} require attention`
            : 'Your case overview'}
        </h2>
        <p className="mt-2 max-w-[650px] text-sm text-white/85">
          {hasCases
            ? 'Review your assigned and otherwise accessible cases below. Urgent and safety-related cases appear first.'
            : 'No cases are currently available to your account. This may reflect your staff permissions or current case assignments.'}
        </p>
      </section>

      <AiAssistantCard assistant={assistant} />

      {focusAreas.length > 0 && (
        <>
          <SectionHeading>
            Case categories
          </SectionHeading>

          <div className="flex flex-wrap gap-3">
            {categories.map((c) => (
              <button
                type="button"
                key={c.id}
                aria-pressed={cat === c.id}
                className="rounded-full border border-mute/50 bg-surface px-[22px] py-2.5 hover:border-brand aria-pressed:border-primary aria-pressed:bg-primary aria-pressed:font-semibold aria-pressed:text-white"
                onClick={() => setCat(c.id)}
              >
                {c.name}
              </button>
            ))}
          </div>
        </>
      )}

      <section ref={caseloadRef} className="scroll-mt-4">
        <SectionHeading>
          Your caseload
          <span className="ml-auto text-sm font-normal text-mute">
            {pagination && pagination.total > 0
              ? `Showing ${from}–${to} of ${pagination.total}`
              : '0 cases'}
          </span>
        </SectionHeading>

        <div
          aria-busy={fetching}
          className={`grid grid-cols-[repeat(auto-fill,minmax(230px,1fr))] gap-4 transition-opacity ${
            fetching ? 'opacity-60' : ''
          }`}
        >
          {rows.length > 0 ? (
            rows.map((c) => (
              <article
                key={c.id}
                className="rounded-[18px] border border-line bg-surface p-3 shadow-[0_4px_16px_rgba(0,0,0,0.05)]"
              >
                <div className="flex items-center gap-3">
                  <Avatar size="md">{initials(c.client)}</Avatar>
                  <div className="min-w-0">
                    <h3 className="truncate font-semibold">{c.client}</h3>
                    <p className="text-xs text-mute">
                      {c.reference || 'Case reference unavailable'}
                    </p>
                  </div>
                </div>

                <div className="mt-4">
                  <Pill tone={c.tone}>{c.status}</Pill>

                  <h4 className="mt-3 font-semibold">{c.issue}</h4>

                  <p className="mt-1 text-sm text-mute">
                    Focus area: {c.cat || 'Unassigned'}
                  </p>

                  {c.urgent && (
                    <p className="mt-2 text-sm font-medium text-red-700">
                      Urgent
                    </p>
                  )}

                  {c.safetyConcern && (
                    <p className="mt-1 text-sm font-medium text-red-700">
                      Safety concern flagged
                    </p>
                  )}

                  <div className="mt-3 space-y-1 border-t border-line pt-3 text-xs text-mute">
                    <p>Deadline: {formatDate(c.deadlineDate)}</p>
                    {c.lead?.full_name && (
                      <p>Lead: {c.lead.full_name}</p>
                    )}
                  </div>

                  <button
                    type="button"
                    className="mt-3 w-full rounded-lg bg-soft p-[10px] font-medium hover:bg-primary hover:text-white"
                    onClick={() => open(c.id)}
                  >
                    View case
                  </button>
                </div>
              </article>
            ))
          ) : (
            <div className="col-span-full">
              <EmptyState>
                {filtering
                  ? 'No cases match your search or selected category.'
                  : 'No cases are currently available.'}
              </EmptyState>
            </div>
          )}
        </div>

        {pagination && (
          <Pagination
            label="Case pages"
            page={pagination.page}
            totalPages={pagination.total_pages}
            onChange={goToPage}
          />
        )}
      </section>
    </>
  )
}
