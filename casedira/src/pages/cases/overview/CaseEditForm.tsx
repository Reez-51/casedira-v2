import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import Button from '../../../component/Button'
import { FormError } from '../../../component/feedback/StateViews'
import { todayIso } from '../../../format'
import {
  CASE_FORM_KEYS,
  caseToFormValues,
  validateCaseEdit,
  type CaseFormValues,
  type CaseUpdateBody,
  type FieldErrors,
} from '../../../forms/case'
import { useAction } from '../../../hooks/useAction'
import { casesApi, type CaseRecord } from '../../../services/casesApi'
import { useApp } from '../../../state/AppContext'
import CaseFormFields, { type FocusAreaChoice } from '../form/CaseFormFields'
import { useServerErrors } from '../form/useServerErrors'
import { explainEditFailure } from './caseEditError'

/**
 * `PATCH /cases/{id}`: the same fields as a new case, starting from the case as it is. Only the fields
 * the person changed are checked and sent; an empty optional field is sent as `null`, which clears it.
 * (The stage has its own form: closing a case needs an outcome in the same request.)
 */
export default function CaseEditForm({
  caseRecord,
  onSaved,
  onCancel,
}: {
  caseRecord: CaseRecord
  onSaved: (message: string) => void
  onCancel: () => void
}) {
  const { focusAreas } = useApp()
  // The case as it was when editing began: what "changed" is measured against, even if a refresh
  // brings a newer copy while the form is open.
  const [initial] = useState<CaseFormValues>(() => caseToFormValues(caseRecord))
  const [values, setValues] = useState<CaseFormValues>(initial)
  const [errors, setErrors] = useState<FieldErrors>({})
  const [nothingChanged, setNothingChanged] = useState(false)
  const [today] = useState(() => todayIso())
  const formRef = useRef<HTMLFormElement>(null)

  const save = useAction(async (body: CaseUpdateBody) => {
    try {
      return await casesApi.update(caseRecord.id, body)
    } catch (error) {
      throw explainEditFailure(error)
    }
  })

  const server = useServerErrors(save.fieldErrors, CASE_FORM_KEYS)
  const shownErrors: FieldErrors = { ...server.fields, ...errors }

  // Only the focus areas in use can be chosen; the case's own one stays on the list so the form can show it.
  const choices = useMemo<FocusAreaChoice[]>(() => {
    const list: FocusAreaChoice[] = focusAreas.map((area) => ({ id: area.id, name: area.name }))
    const current = caseRecord.focus_area
    if (current && !list.some((area) => area.id === current.id)) {
      list.unshift({ id: current.id, name: current.name, retired: !current.active })
    }
    return list
  }, [focusAreas, caseRecord.focus_area])

  // After a failed check (ours, or the server's), move to the first field that needs attention. Keyed on
  // the attempt, not on `errors`, so fixing a field does not pull the cursor away from what is being typed.
  const [failedChecks, setFailedChecks] = useState(0)
  useEffect(() => {
    formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus()
  }, [failedChecks, save.fieldErrors])

  function change<K extends keyof CaseFormValues>(key: K, value: CaseFormValues[K]) {
    setValues((prev) => ({ ...prev, [key]: value }))
    server.dismiss(key)
    setNothingChanged(false)
    setErrors((prev) => {
      if (!(key in prev)) return prev
      const rest = { ...prev }
      delete rest[key]
      return rest
    })
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const checked = validateCaseEdit(initial, values, { today })
    if (checked.changed.length === 0) {
      setNothingChanged(true)
      return
    }
    if (!checked.body) {
      setErrors(checked.errors)
      setFailedChecks((n) => n + 1)
      save.reset()
      return
    }
    setErrors({})
    const updated = await save.run(checked.body)
    if (updated) onSaved('Changes saved.')
  }

  return (
    <form
      ref={formRef}
      onSubmit={handleSubmit}
      noValidate
      autoComplete="off"
      aria-label="Edit the case"
      aria-busy={save.pending}
      className="space-y-5"
    >
      <p className="text-sm text-mute">
        Change what needs changing. Only what you change is saved. Fields marked (optional) can be left empty to
        clear them. To close, hold or reopen the case, use &ldquo;Change stage&rdquo;.
      </p>

      <CaseFormFields
        idPrefix="edit-case"
        values={values}
        errors={shownErrors}
        disabled={save.pending}
        focusAreas={choices}
        today={today}
        onChange={change}
      />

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
          {save.pending ? 'Saving…' : 'Save changes'}
        </Button>
        <Button disabled={save.pending} onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </form>
  )
}
