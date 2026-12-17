import { Link, NavLink, Outlet, useParams } from 'react-router-dom'
import type { Tone } from '../api'
import { CASE_OUTCOMES, CASE_STATUSES, labelOf } from '../forms/case'
import { isApiError } from '../http'
import { CASE_SECTIONS, PATHS } from '../routes'
import { casesApi, type CaseRecord } from '../services/casesApi'
import { useResource } from '../hooks/useResource'
import type { CaseContextValue } from '../pages/cases/caseContext'
import { ErrorState, LoadingState } from './feedback/StateViews'
import Pill from './Pill'

/** What the one `GET /cases/{id}` came to: the case, or "nothing you may see" (a 404). */
type Loaded = { found: true; record: CaseRecord } | { found: false }

const statusTone = (status: string): Tone => (status === 'open' ? 'ok' : status === 'on_hold' ? 'w' : '')

function BackToCases() {
  return (
    <Link to={PATHS.cases} className="inline-block text-sm text-brand hover:underline">
      &larr; Back to cases
    </Link>
  )
}

/**
 * The nested layout of /cases/:caseId: the case's heading and its sections as tabs, with the
 * section itself in the <Outlet />. It owns the page's <h1> and loads the case ONCE
 * (`GET /cases/{id}`); the sections that need it read it with `useCaseContext()`.
 *
 * A case the person may not see is a `404` from the server, the same as one that does not exist:
 * the page says exactly that and nothing more, so it never confirms that a hidden case exists.
 */
export default function CaseLayout() {
  const { caseId = '' } = useParams()

  const { data, error, loading, reload } = useResource<Loaded>(`case:${caseId}`, async (signal) => {
    try {
      return { found: true, record: await casesApi.get(caseId, signal) }
    } catch (e) {
      if (isApiError(e) && e.kind === 'not_found') return { found: false }
      throw e
    }
  })

  if (!data) {
    return (
      <div className="mt-[26px]">
        <BackToCases />
        <h1 className="mt-3 mb-4 text-[34px] phone:text-[26px]">Case</h1>
        {error ? <ErrorState title="The case could not be loaded" message={error} onRetry={reload} /> : <LoadingState label="Loading the case…" />}
      </div>
    )
  }

  if (!data.found) {
    return (
      <div className="mt-[26px]">
        <BackToCases />
        <h1 className="mt-3 mb-2 text-[34px] phone:text-[26px]">Case not found</h1>
        <p className="max-w-[60ch] text-mute">
          There is no case here, or you may not see it. Check the link, or go back to the list to find the case you
          are looking for.
        </p>
        <Link
          to={PATHS.cases}
          className="mt-4 inline-block rounded-[10px] border border-primary bg-primary px-3.5 py-2 text-sm font-semibold text-white hover:bg-primary-2"
        >
          Go to the cases
        </Link>
      </div>
    )
  }

  const c = data.record
  const refreshing = loading
  const context: CaseContextValue = { caseRecord: c, reload, refreshing }

  const stage =
    c.status === 'closed' && c.outcome
      ? `${labelOf(CASE_STATUSES, c.status)}: ${labelOf(CASE_OUTCOMES, c.outcome)}`
      : labelOf(CASE_STATUSES, c.status)

  return (
    <>
      <div className="mt-[26px] mb-5">
        <BackToCases />
        {c.reference && <p className="mt-3 text-xs font-medium tracking-wide text-mute uppercase">{c.reference}</p>}
        <h1 className="mt-1 text-[34px] break-words phone:text-[26px]">{c.title || 'Untitled case'}</h1>

        <div className="mt-3 flex flex-wrap items-center gap-2">
          <Pill tone={statusTone(c.status)}>{stage}</Pill>
          {c.is_urgent && <Pill tone="w">Urgent</Pill>}
          {c.safety_concern && <Pill tone="b">Safety concern</Pill>}
          {c.focus_area && (
            <span className="text-sm text-mute">
              {c.focus_area.name}
              {!c.focus_area.active && ' (retired focus area)'}
            </span>
          )}
        </div>
        {c.client_name && <p className="mt-2 text-sm text-mute break-words">Client: {c.client_name}</p>}
      </div>

      <nav aria-label="Case sections" className="flex flex-wrap gap-2">
        {CASE_SECTIONS.map((section) => (
          <NavLink
            key={section.slug}
            // The overview is the layout's own path; the others are relative to it.
            to={section.slug || '.'}
            end
            className="rounded-full border border-mute/50 bg-surface px-4 py-1.5 text-sm hover:border-brand aria-[current=page]:border-primary aria-[current=page]:bg-primary aria-[current=page]:font-semibold aria-[current=page]:text-white"
          >
            {section.label}
          </NavLink>
        ))}
      </nav>

      <div className="mt-5">
        {/* A refresh that failed: the case on screen is the last one we got, and it may be out of date. */}
        {error && (
          <div className="mb-4">
            <ErrorState title="The case could not be refreshed" message={error} onRetry={reload} />
          </div>
        )}
        <Outlet context={context} />
      </div>
    </>
  )
}
