import { useState } from 'react'
import Button from '../../../../component/Button'
import { SuccessNotice } from '../../../../component/feedback/StateViews'
import { Field } from '../../../../component/form/Field'
import { describedBy, inputClass } from '../../../../component/form/fieldStyle'
import {
  DEFAULT_SUPERVISOR_PRESET,
  DEMOTION_BODY,
  STAFF_LIMITS,
  SUPERVISOR_PRESETS,
  roleLabel,
  validatePromotion,
  type FieldErrors,
  type RoleBody,
} from '../../../../forms/staff'
import { useAction } from '../../../../hooks/useAction'
import { staffApi } from '../../../../services/staffApi'
import ConfirmPanel from '../ConfirmPanel'
import Section from '../Section'
import type { SectionProps } from './types'

/**
 * `PATCH /staff/{id}/role`: promote a paralegal (a `title` is required, and a preset) or demote a
 * supervisor (only `role`). Role, permissions and title change together. Needs view_staff plus
 * manage_supervisors; never for yourself or the Director.
 */
export default function RoleSection({ member, onChanged }: SectionProps) {
  const promoting = member.role === 'paralegal'
  const [title, setTitle] = useState('')
  const [preset, setPreset] = useState<string>(DEFAULT_SUPERVISOR_PRESET)
  const [clientErrors, setClientErrors] = useState<FieldErrors>({})
  // The request waiting for a "yes".
  const [pending, setPending] = useState<RoleBody | null>(null)
  const [done, setDone] = useState('')

  const change = useAction((body: RoleBody) => staffApi.setRole(member.id, body))
  const errors: FieldErrors = { ...clientErrors, ...change.fieldErrors }

  function review() {
    setDone('')
    change.reset()
    if (!promoting) {
      setPending(DEMOTION_BODY)
      return
    }
    const check = validatePromotion({ title, preset })
    setClientErrors(check.errors)
    if (check.body) setPending(check.body)
  }

  async function confirm() {
    if (!pending) return
    const updated = await change.run(pending)
    if (!updated) return // the reason is shown in the panel (for example "already has that role")
    setPending(null)
    setTitle('')
    setDone(`${updated.fullName} is now a ${roleLabel(updated.role).toLowerCase()}.`)
    onChanged(updated)
  }

  const presetLabel = SUPERVISOR_PRESETS.find((p) => p.value === preset)?.label ?? ''

  return (
    <Section
      id="role"
      title="Role"
      description={
        promoting
          ? 'Promote a paralegal to supervisor. Their role, permissions and title change together.'
          : 'Demote a supervisor to paralegal. They get the standard paralegal permissions and their title is cleared.'
      }
    >
      {done && !pending && (
        <div className="mb-3">
          <SuccessNotice>{done}</SuccessNotice>
        </div>
      )}

      {pending ? (
        <ConfirmPanel
          id="role-confirm"
          title={promoting ? `Promote ${member.fullName} to supervisor?` : `Demote ${member.fullName} to paralegal?`}
          confirmLabel={promoting ? 'Promote' : 'Demote'}
          pendingLabel={promoting ? 'Promoting…' : 'Demoting…'}
          pending={change.pending}
          error={change.error || errors.role || errors.title || errors.preset}
          danger={!promoting}
          onConfirm={confirm}
          onCancel={() => setPending(null)}
        >
          {promoting && pending.role === 'supervisor' ? (
            <>
              <p>
                They become a supervisor with the title “{pending.title}” and the <b>{presetLabel}</b> permissions:{' '}
                {SUPERVISOR_PRESETS.find((p) => p.value === pending.preset)?.description.toLowerCase()}
              </p>
              <p>Their focus areas are removed: they only apply to paralegals.</p>
            </>
          ) : (
            <p>They become a paralegal with the standard paralegal permissions, and their title is cleared. Their supervisor permissions are removed.</p>
          )}
        </ConfirmPanel>
      ) : promoting ? (
        <div className="space-y-4">
          <Field id="role-title" label="Title" hint="Shown as a label, such as Team Lead. It grants nothing." error={errors.title}>
            <input
              id="role-title"
              value={title}
              maxLength={STAFF_LIMITS.titleMax}
              autoComplete="off"
              onChange={(event) => {
                setTitle(event.target.value)
                setClientErrors({})
                change.reset()
              }}
              className={inputClass(!!errors.title)}
              {...describedBy('role-title', true, errors.title)}
            />
          </Field>
          <fieldset>
            <legend className="mb-1.5 text-sm font-medium">What they may do as a supervisor</legend>
            <div className="space-y-2">
              {SUPERVISOR_PRESETS.map((p) => (
                <label key={p.value} className="flex items-start gap-2.5 text-sm">
                  <input type="radio" name="role-preset" value={p.value} checked={preset === p.value} onChange={() => setPreset(p.value)} className="mt-1" />
                  <span>
                    <b>{p.label}</b>: {p.description}
                  </span>
                </label>
              ))}
            </div>
            {errors.preset && <p className="mt-1 text-sm text-bad">{errors.preset}</p>}
          </fieldset>
          <Button variant="primary" onClick={review}>
            Review promotion…
          </Button>
        </div>
      ) : (
        <Button onClick={review}>Demote to paralegal…</Button>
      )}
    </Section>
  )
}
