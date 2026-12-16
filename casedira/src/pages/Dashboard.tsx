
import { type ReactNode } from 'react'
import Avatar from '../component/Avatar'
import EmptyState from '../component/EmptyState'
import Pill from '../component/Pill'
import { useApp } from '../state/AppContext'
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
    loading,
    cat,
    setCat,
    q,
    showToast,
  } = useApp()

  const { open } = useCaseDrawer()

  const categories = [
    'All',
    ...Array.from(new Set(cases.map((c) => c.cat).filter(Boolean))).sort(),
  ]

  const needle = q.trim().toLowerCase()

  const rows = cases
    .filter((c) => {
      const matchesCategory = cat === 'All' || c.cat === cat

      const searchable = [
        c.id,
        c.reference,
        c.client,
        c.issue,
        c.cat,
        c.status,
        c.lead?.full_name,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()

      return matchesCategory && searchable.includes(needle)
    })
    .sort((a, b) => {
      // Safety concerns first, then urgent cases.
      const priority = (c: typeof a) =>
        c.safetyConcern ? 0 : c.urgent ? 1 : 2

      return priority(a) - priority(b)
    })

  const openCases = cases.filter((c) => c.status === 'Open').length
  const onHoldCases = cases.filter((c) => c.status === 'On hold').length
  const closedCases = cases.filter((c) => c.status === 'Closed').length
  const urgentCases = cases.filter((c) => c.urgent).length
  const safetyCases = cases.filter((c) => c.safetyConcern).length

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

        <button
          type="button"
          className="ml-auto rounded-[14px] border border-line bg-surface px-5 py-3 font-semibold hover:border-brand"
          onClick={() => showToast('Case creation is not connected yet.')}
        >
          New case
        </button>
      </div>

      <section className="grid grid-cols-2 gap-3 md:grid-cols-5">
        {[
          { label: 'Loaded cases', value: cases.length },
          { label: 'Open', value: openCases },
          { label: 'On hold', value: onHoldCases },
          { label: 'Closed', value: closedCases },
          { label: 'Urgent', value: urgentCases },
        ].map((item) => (
          <div
            key={item.label}
            className="rounded-[16px] border border-line bg-surface p-4"
          >
            <p className="text-sm text-mute">{item.label}</p>
            <p className="mt-2 text-[30px] font-semibold tabular-nums">
              {item.value}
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
          {cases.length > 0
            ? 'Review your assigned and otherwise accessible cases below. Urgent and safety-related cases appear first.'
            : 'No cases are currently available to your account. This may reflect your staff permissions or current case assignments.'}
        </p>
      </section>

      <SectionHeading>
        Case categories
      </SectionHeading>

      <div className="flex flex-wrap gap-3">
        {categories.map((name) => (
          <button
            type="button"
            key={name}
            aria-pressed={cat === name}
            className="rounded-full border border-mute/50 bg-surface px-[22px] py-2.5 hover:border-brand aria-pressed:border-primary aria-pressed:bg-primary aria-pressed:font-semibold aria-pressed:text-white"
            onClick={() => setCat(name)}
          >
            {name}
          </button>
        ))}
      </div>

      <SectionHeading>
        Your caseload
        <span className="ml-auto text-sm font-normal text-mute">
          {rows.length} shown
        </span>
      </SectionHeading>

      <div className="grid grid-cols-[repeat(auto-fill,minmax(230px,1fr))] gap-4">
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
              {cases.length === 0
                ? 'No cases are currently available.'
                : 'No cases match your search or selected category.'}
            </EmptyState>
          </div>
        )}
      </div>
    </>
  )
}
