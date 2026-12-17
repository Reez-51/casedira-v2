import { useRef, useState } from 'react'
import Button from '../../../component/Button'
import { FormError } from '../../../component/feedback/StateViews'
import Pill from '../../../component/Pill'
import { PARTY_ROLE_LABELS } from '../../../forms/party'
import { formatDate } from '../../../format'
import { useAction } from '../../../hooks/useAction'
import type { CaseParty } from '../../../services/caseParties'
import { casePartiesApi } from '../../../services/casePartiesApi'
import CaseDangerButton from '../shared/CaseDangerButton'
import PartyForm from './PartyForm'

type Mode = 'view' | 'edit' | 'remove'

/**
 * One person in the matter. For somebody who may change the case it also edits in place and removes
 * (after a confirmation: the removal is written to the case history with the person's name).
 */
export default function PartyCard({
  caseId,
  party,
  canChange,
  onChanged,
}: {
  caseId: string
  party: CaseParty
  canChange: boolean
  /** The list should be read again; `message` says what happened. */
  onChanged: (message: string) => void
}) {
  const [mode, setMode] = useState<Mode>('view')
  const card = useRef<HTMLLIElement>(null)

  const remove = useAction(async () => {
    await casePartiesApi.remove(caseId, party.id)
    return true as const
  })

  async function confirmRemove() {
    if (await remove.run()) onChanged(`${party.name} was removed from the case. The removal is in the case history.`)
  }

  // Back to the card, and the focus back on its first button ("Change"), where the person was.
  function closeForm() {
    setMode('view')
    requestAnimationFrame(() => card.current?.querySelector('button')?.focus())
  }

  if (mode === 'edit') {
    return (
      <li ref={card} className="rounded-[14px] border border-primary bg-surface p-4">
        <h3 className="mb-3 text-base font-semibold break-words">Change {party.name}</h3>
        <PartyForm
          caseId={caseId}
          party={party}
          onCancel={closeForm}
          onSaved={(saved) => {
            closeForm()
            onChanged(saved ? `Saved the changes to ${saved.name}.` : 'Nothing was changed.')
          }}
        />
      </li>
    )
  }

  return (
    <li ref={card} className="rounded-[14px] border border-line bg-surface p-4">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="min-w-0 text-base font-semibold break-words">{party.name}</h3>
        <Pill>{PARTY_ROLE_LABELS[party.role]}</Pill>
      </div>

      {party.organization && <p className="mt-0.5 text-sm break-words">{party.organization}</p>}

      <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
        {party.email && (
          <>
            <dt className="text-mute">Email</dt>
            <dd className="min-w-0 break-all">
              <a className="text-brand underline" href={`mailto:${encodeURIComponent(party.email).replace('%40', '@')}`}>
                {party.email}
              </a>
            </dd>
          </>
        )}
        {party.phone && (
          <>
            <dt className="text-mute">Phone</dt>
            <dd className="min-w-0 break-words">
              <a className="text-brand underline" href={`tel:${party.phone.replace(/[^\d+]/g, '')}`}>
                {party.phone}
              </a>
            </dd>
          </>
        )}
        {party.notes && (
          <>
            <dt className="text-mute">Notes</dt>
            <dd className="min-w-0 break-words whitespace-pre-wrap">{party.notes}</dd>
          </>
        )}
      </dl>

      <p className="mt-2 text-xs text-mute">
        Added by {party.createdBy?.fullName ?? 'a colleague'} on {formatDate(party.createdAt)}
      </p>

      {canChange && mode === 'view' && (
        <div className="mt-3 flex flex-wrap gap-2">
          <Button size="sm" onClick={() => setMode('edit')} aria-label={`Change ${party.name}`}>
            Change
          </Button>
          <Button size="sm" onClick={() => setMode('remove')} aria-label={`Remove ${party.name}`}>
            Remove
          </Button>
        </div>
      )}

      {mode === 'remove' && (
        <div role="group" aria-label={`Remove ${party.name}`} className="mt-3 space-y-3 rounded-[12px] border border-red-300 bg-red-50 p-3 text-sm text-red-800">
          <p>
            Remove <b className="break-words">{party.name}</b> from this case? This is written to the case history with their name, so the
            record shows they existed. It cannot be undone from here.
          </p>
          <FormError>{remove.error}</FormError>
          <div className="flex flex-wrap gap-2">
            <CaseDangerButton onClick={confirmRemove} disabled={remove.pending}>
              {remove.pending ? 'Removing…' : 'Yes, remove'}
            </CaseDangerButton>
            {/* The safe choice has the focus, so a stray Enter does not remove anybody. */}
            <Button
              autoFocus
              onClick={() => {
                remove.reset()
                closeForm()
              }}
              disabled={remove.pending}
            >
              Keep
            </Button>
          </div>
        </div>
      )}
    </li>
  )
}
