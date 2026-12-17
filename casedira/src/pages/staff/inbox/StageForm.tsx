import { useEffect, useRef, useState, type FormEvent } from 'react'
import Button from '../../../component/Button'
import { FormError } from '../../../component/feedback/StateViews'
import { Field } from '../../../component/form/Field'
import { describedBy, inputClass } from '../../../component/form/fieldStyle'
import { FORM_ERROR, TRIAGE_LIMITS, type Checked, type FieldErrors } from '../../../forms/triage'
import { useAction } from '../../../hooks/useAction'

export interface StageOption {
  value: string
  label: string
  /** Why this move cannot be made right now (the option is shown but cannot be chosen). */
  blockedBy?: string
}

/**
 * "Move it to another stage", for a submission or an application. The pure rules (`check`) say whether
 * the move is allowed and build the request body; the server has the last word, and its sentence is
 * shown when it refuses (a stage that is not allowed from here is a 409 with the reason).
 */
export default function StageForm<B>({
  id,
  options,
  reasonStatuses,
  reasonField,
  reasonLabel,
  reasonHint,
  noMoves,
  check,
  save,
  onSaved,
  disabled,
}: {
  id: string
  options: readonly StageOption[]
  /** The stages that need a written reason. */
  reasonStatuses: readonly string[]
  /** The documented field the reason goes into (`decline_reason`, `status_reason`). */
  reasonField: string
  reasonLabel: string
  reasonHint: string
  /** What to say when no move is possible from here. */
  noMoves: string
  check: (input: { status: string; reason: string }) => Checked<B>
  save: (body: B) => Promise<unknown>
  /** Called after the server accepted the change; `status` is the stage it moved to. */
  onSaved: (status: string) => void
  disabled: boolean
}) {
  const [status, setStatus] = useState('')
  const [reason, setReason] = useState('')
  const [errors, setErrors] = useState<FieldErrors>({})
  const formRef = useRef<HTMLFormElement>(null)
  const action = useAction(async (body: B) => {
    await save(body)
    return true as const
  })

  // After a refusal (ours or the server's), move to the first field that needs attention.
  useEffect(() => {
    if (Object.keys(errors).length > 0 || Object.keys(action.fieldErrors).length > 0) {
      formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus()
    }
  }, [errors, action.fieldErrors])

  if (options.length === 0) return <p className="text-sm text-mute">{noMoves}</p>

  const statusId = `${id}-status`
  const reasonId = `${id}-reason`
  const statusError = errors.status ?? action.fieldErrors.status
  const reasonError = errors[reasonField] ?? action.fieldErrors[reasonField]
  const needsReason = reasonStatuses.includes(status)

  const edited = () => {
    setErrors({})
    action.reset()
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const checked = check({ status, reason })
    if (!checked.body) {
      action.reset()
      setErrors(checked.errors)
      return
    }
    setErrors({})
    if (await action.run(checked.body)) onSaved(status)
  }

  return (
    <form ref={formRef} onSubmit={onSubmit} noValidate aria-busy={action.pending} className="space-y-3.5">
      <fieldset disabled={disabled || action.pending} className="min-w-0 space-y-3.5">
        <Field id={statusId} label="Move it to" error={statusError}>
          <select
            id={statusId}
            value={status}
            onChange={(e) => {
              setStatus(e.target.value)
              edited()
            }}
            className={inputClass(!!statusError)}
            {...describedBy(statusId, false, statusError)}
          >
            <option value="">Choose a stage…</option>
            {options.map((o) => (
              <option key={o.value} value={o.value} disabled={!!o.blockedBy}>
                {o.blockedBy ? `${o.label} (${o.blockedBy})` : o.label}
              </option>
            ))}
          </select>
        </Field>

        {needsReason && (
          <Field id={reasonId} label={reasonLabel} hint={reasonHint} error={reasonError}>
            <textarea
              id={reasonId}
              value={reason}
              rows={3}
              maxLength={TRIAGE_LIMITS.reasonMax}
              onChange={(e) => {
                setReason(e.target.value)
                edited()
              }}
              className={inputClass(!!reasonError)}
              {...describedBy(reasonId, true, reasonError)}
            />
          </Field>
        )}
      </fieldset>

      <FormError>{errors[FORM_ERROR] ?? action.error}</FormError>

      <Button type="submit" variant="primary" disabled={disabled || action.pending} className="phone:w-full">
        {action.pending ? 'Saving…' : 'Change stage'}
      </Button>
    </form>
  )
}
