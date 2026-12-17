import { useEffect, useRef, useState, type FormEvent } from 'react'
import Button from '../../../component/Button'
import { FormError } from '../../../component/feedback/StateViews'
import { Field } from '../../../component/form/Field'
import { describedBy, inputClass } from '../../../component/form/fieldStyle'
import { allowedConflictChecks, checkConflictChange } from '../../../forms/submissions'
import { FORM_ERROR, type FieldErrors } from '../../../forms/triage'
import { useAction } from '../../../hooks/useAction'
import { CONFLICT_CHECKS, type SubmissionUpdate } from '../../../services/submissions'
import { CONFLICT_CHECK_LABELS, labelOf } from '../inbox/display'

/**
 * Record the result of the conflict-of-interest check. A submission can only be accepted once it is
 * Clear, and while it is accepted the check cannot be changed away from Clear: the other results are
 * shown but cannot be chosen.
 */
export default function ConflictCheckForm({
  current,
  save,
  onSaved,
  disabled,
}: {
  current: { status: string; conflict_check: string }
  save: (body: SubmissionUpdate) => Promise<unknown>
  onSaved: (conflictCheck: string) => void
  disabled: boolean
}) {
  const [value, setValue] = useState(current.conflict_check)
  const [errors, setErrors] = useState<FieldErrors>({})
  const formRef = useRef<HTMLFormElement>(null)
  const action = useAction(async (body: SubmissionUpdate) => {
    await save(body)
    return true as const
  })

  useEffect(() => {
    if (Object.keys(errors).length > 0 || Object.keys(action.fieldErrors).length > 0) {
      formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus()
    }
  }, [errors, action.fieldErrors])

  const allowed: readonly string[] = allowedConflictChecks(current.status)
  const error = errors.conflict_check ?? action.fieldErrors.conflict_check

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const checked = checkConflictChange(current, value)
    if (!checked.body) {
      action.reset()
      setErrors(checked.errors)
      return
    }
    setErrors({})
    if (await action.run(checked.body)) onSaved(value)
  }

  return (
    <form ref={formRef} onSubmit={onSubmit} noValidate aria-busy={action.pending} className="space-y-3.5">
      <fieldset disabled={disabled || action.pending} className="min-w-0">
        <Field
          id="conflict-check"
          label="Result of the check"
          hint={current.status === 'accepted' ? 'It is accepted, so the check must stay Clear.' : 'Check the names on the other side of the matter for a conflict of interest.'}
          error={error}
        >
          <select
            id="conflict-check"
            value={value}
            onChange={(e) => {
              setValue(e.target.value)
              setErrors({})
              action.reset()
            }}
            className={inputClass(!!error)}
            {...describedBy('conflict-check', true, error)}
          >
            {CONFLICT_CHECKS.map((c) => (
              <option key={c} value={c} disabled={!allowed.includes(c)}>
                {labelOf(CONFLICT_CHECK_LABELS, c)}
              </option>
            ))}
          </select>
        </Field>
      </fieldset>

      <FormError>{errors[FORM_ERROR] ?? action.error}</FormError>

      <Button type="submit" variant="primary" disabled={disabled || action.pending} className="phone:w-full">
        {action.pending ? 'Saving…' : 'Record result'}
      </Button>
    </form>
  )
}
