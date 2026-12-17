import { useEffect, useRef, useState, type FormEvent } from 'react'
import Button from '../../../../component/Button'
import { FormError } from '../../../../component/feedback/StateViews'
import { Field } from '../../../../component/form/Field'
import { describedBy, inputClass } from '../../../../component/form/fieldStyle'
import { STAFF_LIMITS, validateProfile, type FieldErrors, type ProfileBody } from '../../../../forms/staff'
import { useAction } from '../../../../hooks/useAction'
import type { StaffMember } from '../../../../services/staff'
import { staffApi } from '../../../../services/staffApi'

/**
 * `PATCH /staff/{id}`: the name and the title, and only those (the API ignores anything else). Only
 * the fields that changed are sent. An emptied title clears it.
 */
export default function ProfileForm({
  member,
  onSaved,
  onCancel,
}: {
  member: StaffMember
  onSaved: (next: StaffMember) => void
  onCancel: () => void
}) {
  const [fullName, setFullName] = useState(member.fullName)
  const [title, setTitle] = useState(member.title ?? '')
  const [clientErrors, setClientErrors] = useState<FieldErrors>({})
  const [unchanged, setUnchanged] = useState(false)
  const formRef = useRef<HTMLFormElement>(null)

  const save = useAction((body: ProfileBody) => staffApi.update(member.id, body))
  const errors: FieldErrors = { ...clientErrors, ...save.fieldErrors }

  // After a failed check, move to the first field that needs attention.
  const errorCount = Object.keys(errors).length
  useEffect(() => {
    if (errorCount > 0) formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus()
  }, [errorCount])

  function edited(setter: (value: string) => void) {
    return (value: string) => {
      setter(value)
      setClientErrors({})
      setUnchanged(false)
      save.reset()
    }
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    const check = validateProfile({ fullName: member.fullName, title: member.title }, { fullName, title })
    if (!check.body) {
      setClientErrors(check.errors)
      setUnchanged(check.unchanged)
      return
    }
    const next = await save.run(check.body)
    if (next) onSaved(next)
  }

  return (
    <form ref={formRef} onSubmit={submit} noValidate className="space-y-4">
      <Field id="profile-name" label="Full name" error={errors.full_name}>
        <input
          id="profile-name"
          value={fullName}
          maxLength={STAFF_LIMITS.nameMax}
          autoComplete="off"
          onChange={(event) => edited(setFullName)(event.target.value)}
          className={inputClass(!!errors.full_name)}
          {...describedBy('profile-name', false, errors.full_name)}
        />
      </Field>

      <Field
        id="profile-title"
        label="Title"
        optional
        hint="A label only, such as Team Lead. It grants nothing: what a person may do comes from their permissions. Leave it empty to remove it."
        error={errors.title}
      >
        <input
          id="profile-title"
          value={title}
          maxLength={STAFF_LIMITS.titleMax}
          autoComplete="off"
          onChange={(event) => edited(setTitle)(event.target.value)}
          className={inputClass(!!errors.title)}
          {...describedBy('profile-title', true, errors.title)}
        />
      </Field>

      <FormError>{save.error}</FormError>
      {unchanged && (
        <p role="status" className="text-sm text-mute">
          Nothing has changed.
        </p>
      )}

      <div className="flex flex-wrap gap-2">
        <Button type="submit" variant="primary" disabled={save.pending}>
          {save.pending ? 'Saving…' : 'Save changes'}
        </Button>
        <Button onClick={onCancel} disabled={save.pending}>
          Cancel
        </Button>
      </div>
    </form>
  )
}
