import { useState } from 'react'
import EmptyState from '../../component/EmptyState'
import { ErrorState, LoadingState, SuccessNotice } from '../../component/feedback/StateViews'
import PageHeader from '../../component/PageHeader'
import { FOCUS_AREA_VIEWS, activeFilterOf, type FocusAreaView } from '../../forms/focusArea'
import { useResource } from '../../hooks/useResource'
import { focusAreasApi } from '../../services/focusAreasApi'
import { useApp } from '../../state/AppContext'
import { useCan } from '../../state/useCan'
import { useUrlParam } from '../../url'
import CreateFocusAreaForm from './focus/CreateFocusAreaForm'
import FocusAreaRow from './focus/FocusAreaRow'
import { focusAreaParams } from './focus/focusParams'

/*
 * `/focus-areas`: the categories cases belong to (`GET /focus-areas`: any signed-in staff). Creating and
 * changing them needs `manage_focus_areas`; without it the list is read-only and there are no buttons.
 * After any change the dashboard's category chips are reloaded (`refreshCases`).
 */

const VIEW_LABELS: Record<FocusAreaView, string> = { all: 'All', active: 'Active', retired: 'Retired' }

export default function FocusAreasPage() {
  const can = useCan()
  const { refreshCases } = useApp()
  const canManage = can({ all: ['manage_focus_areas'] })

  const [view, setView] = useUrlParam(focusAreaParams, 'faView')
  const [notice, setNotice] = useState('')

  const { data, error, loading, reload } = useResource(
    `focus-areas:${view}`,
    (signal) => focusAreasApi.list({ active: activeFilterOf(view) }, signal),
    { keepPrevious: true },
  )

  /** Something changed on the server: say so, read the list again, and refresh the dashboard's chips. */
  function changed(message: string) {
    setNotice(message)
    reload()
    void refreshCases()
  }

  let body
  if (!data && loading) {
    body = <LoadingState label="Loading focus areas…" />
  } else if (!data) {
    body = <ErrorState message={error ?? 'The focus areas could not be loaded.'} onRetry={reload} title="The focus areas could not be loaded" />
  } else if (data.length === 0) {
    body = (
      <EmptyState>
        {view === 'all' ? (
          <p>{canManage ? 'There are no focus areas yet. Create the first one above.' : 'There are no focus areas yet. A supervisor can create them.'}</p>
        ) : view === 'active' ? (
          <p>No active focus areas.</p>
        ) : (
          <p>No retired focus areas.</p>
        )}
      </EmptyState>
    )
  } else {
    body = (
      <>
        {error && (
          <div className="mb-3">
            <ErrorState message={error} onRetry={reload} title="The list could not be refreshed" />
          </div>
        )}
        <ul aria-busy={loading} aria-label="Focus areas" className={`space-y-2.5 transition-opacity ${loading ? 'opacity-60' : ''}`}>
          {data.map((area) => (
            <FocusAreaRow key={area.id} area={area} canManage={canManage} onChanged={changed} />
          ))}
        </ul>
      </>
    )
  }

  return (
    <>
      <PageHeader
        title="Focus areas"
        description={
          canManage
            ? 'The categories cases belong to. A paralegal covers one or more. Retire an area instead of deleting it: nothing is ever deleted.'
            : 'The categories cases belong to. A paralegal covers one or more. Supervisors with the right permission can add and change them.'
        }
      />

      {canManage && <CreateFocusAreaForm onCreated={(name) => changed(`“${name}” was created. It is active and shows on the public form.`)} />}

      {notice && (
        <div className="mb-4">
          <SuccessNotice>{notice}</SuccessNotice>
        </div>
      )}

      <h2 className="mb-2 text-xl">List of focus areas</h2>
      <div role="group" aria-label="Show" className="mb-4 flex flex-wrap gap-2">
        {FOCUS_AREA_VIEWS.map((option) => (
          <button
            key={option}
            type="button"
            aria-pressed={view === option}
            onClick={() => setView(option)}
            className="rounded-full border border-mute/50 bg-surface px-5 py-2 hover:border-brand aria-pressed:border-primary aria-pressed:bg-primary aria-pressed:font-semibold aria-pressed:text-white"
          >
            {VIEW_LABELS[option]}
          </button>
        ))}
      </div>

      {body}
    </>
  )
}
