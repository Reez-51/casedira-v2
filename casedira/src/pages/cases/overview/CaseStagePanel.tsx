import { useState, type FormEvent } from 'react'
import Button from '../../../component/Button'
import { FormError } from '../../../component/feedback/StateViews'
import { Field } from '../../../component/form/Field'
import { describedBy, inputClass } from '../../../component/form/fieldStyle'
import {
  CASE_LIMITS,
  CASE_OUTCOMES,
  CASE_STATUSES,
  allowedMoves,
  labelOf,
  validateStageChange,
  type FieldErrors,
  type StageBody,
} from '../../../forms/case'
import { useAction } from '../../../hooks/useAction'
import { casesApi, type CaseRecord } from '../../../services/casesApi'
import { useServerErrors } from '../form/useServerErrors'
import { explainEditFailure } from './caseEditError'

/**
 * Change the stage (`PATCH /cases/{id}` with `status`). The API's rules: open and on hold go to each
 * other, either can be closed, a closed case can only be reopened; closing needs an `outcome` in the
 * same request and reopening clears it. The server answers any other move with a 409 and its reason,
 * which is shown as it is.
 */
export default function CaseStagePanel({
  caseRecord,
  onSaved,
  onCancel,
}: {
  caseRecord: CaseRecord
  onSaved: (message: string) => void
  onCancel: () => void
}) {
  const moves = allowedMoves(caseRecord.status)
  const [status, setStatus] = useState(moves[0] ?? '')
  const [outcome, setOutcome] = useState('')
  const [closingNotes, setClosingNotes] = useState('')
  const [errors, setErrors] = useState<FieldErrors>({})

  const save = useAction(async (body: StageBody) => {
    try {
      return await casesApi.update(caseRecord.id, body)
    } catch (error) {
      throw explainEditFailure(error)
    }
  })
  const server = useServerErrors(save.fieldErrors, ['status', 'outcome', 'closing_notes'])
  const shownErrors: FieldErrors = { ...server.fields, ...errors }

  const closing = status === 'closed'
  const reopening = caseRecord.status === 'closed' && status === 'open'

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const checked = validateStageChange(caseRecord.status, { status, outcome, closingNotes })
    if (!checked.body) {
      setErrors(checked.errors)
      save.reset()
      return
    }
    setErrors({})
    const updated = await save.run(checked.body)
    if (updated) onSaved(`The case is now ${labelOf(CASE_STATUSES, checked.body.status).toLowerCase()}.`)
  }

  if (moves.length === 0) {
    return (
      <div className="rounded-[16px] border border-line bg-surface p-5">
        <p className="text-sm">This case is {labelOf(CASE_STATUSES, caseRecord.status)}, and its stage cannot be changed from here.</p>
        <Button className="mt-3" onClick={onCancel}>
          Close
        </Button>
      </div>
    )
  }

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      aria-labelledby="case-stage-heading"
      aria-busy={save.pending}
      className="space-y-4 rounded-[16px] border border-line bg-surface p-5 phone:p-4"
    >
      <h2 id="case-stage-heading" className="text-[20px]">
        Change the stage
      </h2>
      <p className="text-sm text-mute">
        The case is now <b className="text-ink">{labelOf(CASE_STATUSES, caseRecord.status)}</b>. Every change of stage
        is added to the case history, with your name, and cannot be edited.
      </p>

      <Field id="stage-status" label="Move the case to" error={shownErrors.status}>
        <select
          id="stage-status"
          value={status}
          disabled={save.pending}
          onChange={(e) => {
            setStatus(e.target.value)
            server.dismiss('status')
          }}
          className={inputClass(!!shownErrors.status)}
          {...describedBy('stage-status', false, shownErrors.status)}
        >
          {moves.map((value) => (
            <option key={value} value={value}>
              {labelOf(CASE_STATUSES, value)}
            </option>
          ))}
        </select>
      </Field>

      {reopening && <p className="text-sm text-mute">Reopening clears the outcome the case was closed with.</p>}

      {closing && (
        <>
          <Field id="stage-outcome" label="How did it end?" error={shownErrors.outcome} hint="Closing a case needs an outcome.">
            <select
              id="stage-outcome"
              value={outcome}
              disabled={save.pending}
              aria-required="true"
              onChange={(e) => {
                setOutcome(e.target.value)
                server.dismiss('outcome')
              }}
              className={inputClass(!!shownErrors.outcome)}
              {...describedBy('stage-outcome', true, shownErrors.outcome)}
            >
              <option value="">Choose an outcome</option>
              {CASE_OUTCOMES.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </Field>

          <Field
            id="stage-notes"
            label="Closing notes"
            optional
            error={shownErrors.closing_notes}
            hint={`How it ended, for whoever reads this case later. ${closingNotes.trim().length} of ${CASE_LIMITS.closingNotesMax.toLocaleString('en')} characters.`}
          >
            <textarea
              id="stage-notes"
              rows={4}
              value={closingNotes}
              disabled={save.pending}
              onChange={(e) => {
                setClosingNotes(e.target.value)
                server.dismiss('closing_notes')
              }}
              className={inputClass(!!shownErrors.closing_notes)}
              {...describedBy('stage-notes', true, shownErrors.closing_notes)}
            />
          </Field>
        </>
      )}

      {server.unplaced.length > 0 && (
        <FormError>
          {server.unplaced.map(([field, message]) => (
            <p key={field}>{message}</p>
          ))}
        </FormError>
      )}
      <FormError>{save.error}</FormError>

      <div className="flex flex-wrap gap-2">
        <Button type="submit" variant="primary" disabled={save.pending}>
          {save.pending ? 'Saving…' : closing ? 'Close the case' : reopening ? 'Reopen the case' : 'Change the stage'}
        </Button>
        <Button disabled={save.pending} onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </form>
  )
}
