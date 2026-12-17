import { useMemo, useState, type FormEvent } from 'react'
import Button from '../../../component/Button'
import { ErrorState, FormError, LoadingState } from '../../../component/feedback/StateViews'
import { Field } from '../../../component/form/Field'
import { describedBy, inputClass } from '../../../component/form/fieldStyle'
import { CASE_LIMITS, validateAssignment, type FieldErrors } from '../../../forms/case'
import { useAction } from '../../../hooks/useAction'
import { useResource } from '../../../hooks/useResource'
import { casesApi, type CaseRecord } from '../../../services/casesApi'
import { useServerErrors } from '../form/useServerErrors'
import { personLabel } from '../caseEvents'

interface Candidate {
  id: string
  name: string
  email: string | null
  /** On the case now but not in the list of active paralegals (or the list could not be read). */
  current: boolean
}

/**
 * `PUT /cases/{id}/assignments`: choose the lead and up to 10 supporting paralegals. The call REPLACES
 * the whole set, so the form starts from who is on the case and sends everyone it keeps.
 *
 * Who can be offered: the API lists staff only to people with `view_staff` (`GET /staff`). Without it
 * the form can only rearrange or remove the people already on the case (their ids come with the case),
 * and says so. Only active paralegals can be assigned: the server answers anything else with a 400.
 */
export default function CaseAssignmentEditor({
  caseRecord,
  canListStaff,
  loseAccessWarning,
  onSaved,
  onCancel,
}: {
  caseRecord: CaseRecord
  /** The person has `view_staff`: the list of paralegals can be read. */
  canListStaff: boolean
  /** Removing the signed-in person may take the case out of their sight (they only see it by assignment). */
  loseAccessWarning: { myId: string } | null
  onSaved: (message: string) => void
  onCancel: () => void
}) {
  const staff = useResource('assignable-people', (signal) =>
    canListStaff ? casesApi.assignablePeople(signal) : Promise.resolve({ people: [], truncated: false }),
  )

  const [initial] = useState(() => ({
    leadId: caseRecord.assignees.find((a) => a.role === 'lead')?.id ?? caseRecord.lead?.id ?? '',
    supportIds: caseRecord.assignees.filter((a) => a.role !== 'lead').map((a) => a.id),
  }))
  const [leadId, setLeadId] = useState(initial.leadId)
  const [supportIds, setSupportIds] = useState<string[]>(initial.supportIds)
  const [errors, setErrors] = useState<FieldErrors>({})
  const [nothingChanged, setNothingChanged] = useState(false)

  const save = useAction(async (body: { lead_id: string | null; support_ids: string[] }) => casesApi.assign(caseRecord.id, body))
  const server = useServerErrors(save.fieldErrors, ['lead_id', 'support_ids'])
  const shown: FieldErrors = { ...server.fields, ...errors }

  // The people to choose from: the active paralegals the API listed, plus whoever is on the case now.
  const candidates = useMemo<Candidate[]>(() => {
    const listed = staff.data?.people ?? []
    const known = new Set(listed.map((p) => p.id))
    const present: Candidate[] = caseRecord.assignees
      .filter((a) => !known.has(a.id))
      .map((a) => ({ id: a.id, name: personLabel(a), email: null, current: true }))
    return [...present, ...listed.map((p) => ({ id: p.id, name: p.full_name, email: p.email, current: false }))]
  }, [staff.data, caseRecord.assignees])

  function toggleSupport(id: string, on: boolean) {
    setSupportIds((ids) => (on ? [...ids.filter((x) => x !== id), id] : ids.filter((x) => x !== id)))
    setNothingChanged(false)
    server.dismiss('support_ids')
    setErrors((prev) => ({ ...prev, support_ids: undefined }))
  }

  function chooseLead(id: string) {
    setLeadId(id)
    // A lead is not also a supporter.
    setSupportIds((ids) => ids.filter((x) => x !== id))
    setNothingChanged(false)
    server.dismiss('lead_id')
    setErrors((prev) => ({ ...prev, lead_id: undefined }))
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const checked = validateAssignment(initial, { leadId, supportIds })
    if (!checked.body) {
      setErrors(checked.errors)
      save.reset()
      return
    }
    if (!checked.changed) {
      setNothingChanged(true)
      return
    }
    setErrors({})
    const updated = await save.run(checked.body)
    if (updated) onSaved('Who works on the case has been saved.')
  }

  const keepsMe = loseAccessWarning ? leadId === loseAccessWarning.myId || supportIds.includes(loseAccessWarning.myId) : true
  const amOnCase = loseAccessWarning
    ? initial.leadId === loseAccessWarning.myId || initial.supportIds.includes(loseAccessWarning.myId)
    : false
  const supportFull = supportIds.length >= CASE_LIMITS.supportMax

  return (
    <form onSubmit={handleSubmit} noValidate aria-busy={save.pending} aria-label="Choose who works on the case" className="space-y-4">
      {!canListStaff && (
        <p className="rounded-[14px] border border-line bg-soft px-4 py-3 text-sm">
          You cannot see the list of staff, so you can change who leads and remove people who are on the case now, but
          you cannot add someone new. A person who can view staff can add them.
        </p>
      )}
      {canListStaff && staff.loading && !staff.data && <LoadingState label="Loading the paralegals…" />}
      {canListStaff && staff.error && !staff.data && (
        <ErrorState title="The list of paralegals could not be loaded" message={staff.error} onRetry={staff.reload} />
      )}
      {canListStaff && staff.data?.truncated && (
        <p className="text-sm text-mute">Only the first paralegals are listed: the team is larger than this form reads.</p>
      )}

      <Field id="assign-lead" label="Lead" optional hint="The paralegal who leads the case." error={shown.lead_id}>
        <select
          id="assign-lead"
          value={leadId}
          disabled={save.pending}
          onChange={(e) => chooseLead(e.target.value)}
          className={inputClass(!!shown.lead_id)}
          {...describedBy('assign-lead', true, shown.lead_id)}
        >
          <option value="">No lead</option>
          {candidates.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
              {c.current ? ' (on the case now)' : ''}
            </option>
          ))}
        </select>
      </Field>

      <fieldset disabled={save.pending} className="min-w-0" aria-describedby="assign-support-hint">
        <legend className="mb-1.5 text-sm font-medium">
          Supporting paralegals <span className="font-normal text-mute">(optional, up to {CASE_LIMITS.supportMax})</span>
        </legend>
        {candidates.length === 0 ? (
          <p className="text-sm text-mute">There is nobody to choose from.</p>
        ) : (
          <ul className="max-h-64 space-y-1 overflow-auto rounded-[10px] border border-line bg-surface p-2">
            {candidates.map((c) => {
              const checked = supportIds.includes(c.id)
              const isLead = c.id === leadId
              return (
                <li key={c.id}>
                  <label className="flex min-h-9 items-center gap-2.5 rounded-[8px] px-2 hover:bg-soft">
                    <input
                      type="checkbox"
                      checked={checked}
                      disabled={isLead || (!checked && supportFull)}
                      onChange={(e) => toggleSupport(c.id, e.target.checked)}
                      className="size-4 accent-primary"
                    />
                    <span className="min-w-0 break-words">
                      {c.name}
                      {c.email && <span className="text-mute"> · {c.email}</span>}
                      {c.current && <span className="text-mute"> (on the case now)</span>}
                      {isLead && <span className="text-mute"> (the lead)</span>}
                    </span>
                  </label>
                </li>
              )
            })}
          </ul>
        )}
        <p id="assign-support-hint" className="mt-1 text-xs text-mute">
          {supportIds.length} chosen. {supportFull ? 'That is the most a case can have. ' : ''}Only active paralegals can be
          assigned. People you leave out are taken off the case.
        </p>
        {shown.support_ids && (
          <p role="alert" className="mt-1 text-sm text-bad">
            {shown.support_ids}
          </p>
        )}
      </fieldset>

      {amOnCase && !keepsMe && (
        <p role="alert" className="rounded-[14px] border border-warn/40 bg-warn-soft px-4 py-3 text-sm">
          You are taking yourself off this case. If you can only see cases you are assigned to, it will disappear from
          your list once you save.
        </p>
      )}

      {server.unplaced.length > 0 && (
        <FormError>
          {server.unplaced.map(([field, message]) => (
            <p key={field}>{message}</p>
          ))}
        </FormError>
      )}
      <FormError>{save.error}</FormError>
      {nothingChanged && (
        <p role="status" className="text-sm text-mute">
          You have not changed anything yet.
        </p>
      )}

      <div className="flex flex-wrap gap-2">
        <Button type="submit" variant="primary" disabled={save.pending}>
          {save.pending ? 'Saving…' : 'Save who works on the case'}
        </Button>
        <Button disabled={save.pending} onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </form>
  )
}
