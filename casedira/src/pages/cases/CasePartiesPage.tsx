import { useState } from 'react'
import { useParams } from 'react-router-dom'
import Button from '../../component/Button'
import EmptyState from '../../component/EmptyState'
import { ErrorState, LoadingState } from '../../component/feedback/StateViews'
import { useResource } from '../../hooks/useResource'
import { casePartiesApi } from '../../services/casePartiesApi'
import { useCaseWriteAccess } from './caseAccess/useCaseWriteAccess'
import PartyCard from './parties/PartyCard'
import PartyForm from './parties/PartyForm'
import CaseNotice from './shared/CaseNotice'

/**
 * `/cases/:caseId/parties`: the other people in the matter (the opposing party, witnesses, counsel).
 * Anyone who may see the case reads the list; adding, changing and removing are for "a paralegal
 * assigned to the case, or a supervisor with edit_cases and view_all_cases" (the server enforces it).
 * The case's own heading and tabs come from CaseLayout, so this section only has an h2.
 */
export default function CasePartiesPage() {
  const { caseId = '' } = useParams()
  const { access, mayWrite } = useCaseWriteAccess(caseId)
  const parties = useResource(`parties:${caseId}`, (signal) => casePartiesApi.list(caseId, signal))

  const [adding, setAdding] = useState(false)
  // What just happened, in words: it has to outlive the row it is about (a removed party is gone).
  const [notice, setNotice] = useState('')

  // Closing the form puts the focus back on the button that opened it.
  function closeAdd() {
    setAdding(false)
    requestAnimationFrame(() => document.getElementById('parties-add')?.focus())
  }

  function changed(message: string) {
    setNotice(message)
    parties.reload()
  }

  return (
    <section aria-labelledby="parties-heading" className="space-y-4">
      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-0">
          <h2 id="parties-heading" className="text-[22px]">
            Parties
          </h2>
          <p className="mt-1 text-sm text-mute">
            The other people in the matter: the opposing party, witnesses and counsel. The client is on the case itself.
          </p>
        </div>
        {mayWrite && !adding && (
          <Button
            id="parties-add"
            variant="primary"
            className="ml-auto phone:ml-0 phone:w-full"
            onClick={() => {
              setNotice('')
              setAdding(true)
            }}
          >
            Add a party
          </Button>
        )}
      </div>

      {notice && <CaseNotice message={notice} />}

      {adding && (
        <div className="rounded-[16px] border border-primary bg-surface p-5 phone:p-4">
          <h3 className="mb-4 text-lg font-semibold">Add a party</h3>
          <PartyForm
            caseId={caseId}
            onCancel={closeAdd}
            onSaved={(saved) => {
              closeAdd()
              if (saved) changed(`Added ${saved.name}.`)
            }}
          />
        </div>
      )}

      {access === 'denied' && (
        <p className="text-sm text-mute">
          You can read the parties. Only people assigned to this case, and supervisors who can edit every case, can add or change them.
        </p>
      )}

      {parties.error && !parties.data && <ErrorState message={parties.error} onRetry={parties.reload} title="The parties could not be loaded" />}
      {!parties.data && !parties.error && <LoadingState label="Loading the parties…" />}

      {parties.data && parties.data.length === 0 && (
        <EmptyState>
          <p className="font-semibold text-ink">No other parties recorded yet</p>
          <p className="mt-1 text-sm">
            {mayWrite
              ? 'Add the opposing party, witnesses and counsel as they come up. Adding someone is written to the case history.'
              : 'When the opposing party, witnesses or counsel are recorded, they will be listed here.'}
          </p>
        </EmptyState>
      )}

      {parties.data && parties.data.length > 0 && (
        <>
          {parties.error && <ErrorState message={parties.error} onRetry={parties.reload} title="The list may be out of date" />}
          <ul aria-label="Parties" className="space-y-3">
            {parties.data.map((party) => (
              <PartyCard key={party.id} caseId={caseId} party={party} canChange={mayWrite} onChanged={changed} />
            ))}
          </ul>
        </>
      )}
    </section>
  )
}
