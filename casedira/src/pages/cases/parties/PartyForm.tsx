import { useEffect, useRef, useState, type FormEvent } from 'react'
import Button from '../../../component/Button'
import { FormError } from '../../../component/feedback/StateViews'
import { Field } from '../../../component/form/Field'
import { describedBy, inputClass } from '../../../component/form/fieldStyle'
import { errorFor, leftoverErrors, type FieldErrors } from '../../../forms/caseFormErrors'
import {
  EMPTY_PARTY_FORM,
  PARTY_LIMITS,
  PARTY_ROLES,
  PARTY_ROLE_LABELS,
  formFromParty,
  isEmptyPatch,
  validateNewParty,
  validatePartyEdit,
  type PartyBody,
  type PartyForm as PartyFormState,
  type PartyPatch,
} from '../../../forms/party'
import { createIdempotencyKeeper, isApiError } from '../../../http'
import type { CaseParty } from '../../../services/caseParties'
import { casePartiesApi } from '../../../services/casePartiesApi'
import { useAction } from '../../../hooks/useAction'

/** The fields the form shows: a server error for any other field would otherwise be invisible. */
const SHOWN_FIELDS = ['role', 'name', 'organization', 'email', 'phone', 'notes']

/**
 * Add a party (no `party`), or change one (`party`): the same fields, two requests.
 *
 *  - Adding holds ONE Idempotency-Key for the form (`createIdempotencyKeeper`), so a double click or a
 *    retry after a lost answer adds one person. An edited form gets a new key (see the keeper).
 *  - Changing sends ONLY the fields that were changed, so a colleague's change to another field is kept.
 *  - Our own check runs first (the documented limits); the server's `400` details land on the same fields.
 */
export default function PartyForm({
  caseId,
  party,
  onSaved,
  onCancel,
}: {
  caseId: string
  party?: CaseParty
  /** Called with the saved party (`null` when an edit changed nothing). */
  onSaved: (party: CaseParty | null) => void
  onCancel: () => void
}) {
  const [form, setForm] = useState<PartyFormState>(party ? formFromParty(party) : EMPTY_PARTY_FORM)
  const [localErrors, setLocalErrors] = useState<FieldErrors>({})
  const [keys] = useState(() => createIdempotencyKeeper())
  const formRef = useRef<HTMLFormElement>(null)
  const prefix = party ? `party-${party.id}` : 'party-new'

  const add = useAction(async (body: PartyBody) => {
    try {
      const saved = await casePartiesApi.add(caseId, body, keys.current(JSON.stringify(body)))
      keys.done() // the next party is a new thing
      return saved
    } catch (error) {
      if (isApiError(error) && error.kind === 'idempotency_key_reused') keys.done()
      throw error
    }
  })
  const edit = useAction((patch: PartyPatch) => casePartiesApi.update(caseId, party?.id ?? '', patch))
  const action = party ? edit : add

  // Our check and the server's, per field. After a failed check, the first field that needs attention gets the focus.
  const serverErrors = action.fieldErrors
  const errorOf = (field: string) => localErrors[field] ?? errorFor(serverErrors, field)
  const hasErrors = Object.keys(localErrors).length > 0 || Object.keys(serverErrors).length > 0
  useEffect(() => {
    if (hasErrors) formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus()
  }, [hasErrors, localErrors, serverErrors])

  function change<K extends keyof PartyFormState>(key: K, value: PartyFormState[K]) {
    setForm((prev) => ({ ...prev, [key]: value }))
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (party) {
      const checked = validatePartyEdit(party, form)
      setLocalErrors(checked.errors)
      if (!checked.body) return
      // Nothing changed: there is nothing to send.
      if (isEmptyPatch(checked.body)) return onSaved(null)
      const saved = await edit.run(checked.body)
      if (saved) onSaved(saved)
    } else {
      const checked = validateNewParty(form)
      setLocalErrors(checked.errors)
      if (!checked.body) return
      const saved = await add.run(checked.body)
      if (saved) onSaved(saved)
    }
  }

  const pending = action.pending
  const id = (field: string) => `${prefix}-${field}`
  const extra = leftoverErrors(serverErrors, SHOWN_FIELDS)

  return (
    <form ref={formRef} onSubmit={submit} noValidate aria-busy={pending} aria-label={party ? `Change ${party.name}` : 'Add a party'} className="space-y-4">
      <Field id={id('role')} label="How are they involved?" error={errorOf('role')}>
        <select
          id={id('role')}
          value={form.role}
          onChange={(e) => change('role', e.target.value as PartyFormState['role'])}
          disabled={pending}
          className={inputClass(!!errorOf('role'))}
          {...describedBy(id('role'), false, errorOf('role'))}
        >
          {PARTY_ROLES.map((role) => (
            <option key={role} value={role}>
              {PARTY_ROLE_LABELS[role]}
            </option>
          ))}
        </select>
      </Field>

      <Field id={id('name')} label="Name" error={errorOf('name')}>
        <input
          id={id('name')}
          value={form.name}
          onChange={(e) => change('name', e.target.value)}
          autoComplete="off"
          maxLength={PARTY_LIMITS.nameMax}
          disabled={pending}
          className={inputClass(!!errorOf('name'))}
          {...describedBy(id('name'), false, errorOf('name'))}
        />
      </Field>

      <Field id={id('organization')} label="Organisation" optional error={errorOf('organization')}>
        <input
          id={id('organization')}
          value={form.organization}
          onChange={(e) => change('organization', e.target.value)}
          autoComplete="off"
          maxLength={PARTY_LIMITS.organizationMax}
          disabled={pending}
          className={inputClass(!!errorOf('organization'))}
          {...describedBy(id('organization'), false, errorOf('organization'))}
        />
      </Field>

      <div className="grid grid-cols-2 gap-4 phone:grid-cols-1">
        <Field id={id('email')} label="Email" optional error={errorOf('email')}>
          <input
            id={id('email')}
            type="email"
            value={form.email}
            onChange={(e) => change('email', e.target.value)}
            autoComplete="off"
            autoCapitalize="none"
            maxLength={PARTY_LIMITS.emailMax}
            disabled={pending}
            className={inputClass(!!errorOf('email'))}
            {...describedBy(id('email'), false, errorOf('email'))}
          />
        </Field>

        <Field id={id('phone')} label="Phone" optional hint="With the country code, like +234 803 555 0199." error={errorOf('phone')}>
          <input
            id={id('phone')}
            type="tel"
            value={form.phone}
            onChange={(e) => change('phone', e.target.value)}
            autoComplete="off"
            disabled={pending}
            className={inputClass(!!errorOf('phone'))}
            {...describedBy(id('phone'), true, errorOf('phone'))}
          />
        </Field>
      </div>

      <Field id={id('notes')} label="Notes" optional hint={`Up to ${PARTY_LIMITS.notesMax} characters.`} error={errorOf('notes')}>
        <textarea
          id={id('notes')}
          value={form.notes}
          onChange={(e) => change('notes', e.target.value)}
          rows={3}
          maxLength={PARTY_LIMITS.notesMax}
          disabled={pending}
          className={inputClass(!!errorOf('notes'))}
          {...describedBy(id('notes'), true, errorOf('notes'))}
        />
      </Field>

      <FormError>{action.error || (extra.length > 0 ? extra.join(' ') : '')}</FormError>

      <div className="flex flex-wrap gap-2">
        <Button type="submit" variant="primary" disabled={pending}>
          {pending ? 'Saving…' : party ? 'Save changes' : 'Add party'}
        </Button>
        <Button onClick={onCancel} disabled={pending}>
          Cancel
        </Button>
      </div>
    </form>
  )
}
