import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import Button from '../component/Button'
import { ResendButton, WaitingToActivate } from '../component/InvitationList'
import {
  DEFAULT_SUPERVISOR_PRESET,
  INVITE_LIMITS,
  SUPERVISOR_PRESETS,
  formFieldErrors,
  validateParalegalInvite,
  validateSupervisorInvite,
  type FieldErrors,
  type SupervisorPreset,
} from '../forms/invite'
import { ApiError, createIdempotencyKeeper, fieldErrors, isApiError, userMessage } from '../http'
import { invitationsApi, type InviteResult, type StaffRole } from '../services'
import { useApp } from '../state/AppContext'
import { useCan } from '../state/useCan'

/*
 * `/staff/invite`: invite a paralegal or a supervisor. The backend creates the account and emails
 * the person a one-time link to /accept-invite; THEY choose their own password, and nobody here ever
 * sees a token or a password. Who may invite whom is the server's rule (a paralegal needs
 * `onboard_paralegals`, a supervisor `manage_supervisors`, focus areas also `manage_paralegal_focus`):
 * the page only shows the forms the signed-in person's permissions allow, and shows the server's
 * answer when it still says no.
 */

const INPUT =
  'w-full rounded-[10px] border bg-surface px-3 py-2.5 outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 disabled:opacity-60'

function Field({
  id,
  label,
  hint,
  error,
  children,
}: {
  id: string
  label: string
  hint?: string
  error?: string
  children: ReactNode
}) {
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium">
        {label}
      </label>
      {children}
      {hint && !error && (
        <p id={`${id}-hint`} className="mt-1 text-xs text-mute">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${id}-error`} className="mt-1 text-sm text-bad">
          {error}
        </p>
      )}
    </div>
  )
}

/** The aria attributes that tie an input to its hint and error. */
const describe = (id: string, hint: boolean, error?: string) => ({
  'aria-invalid': error ? (true as const) : undefined,
  'aria-describedby': [hint && !error ? `${id}-hint` : '', error ? `${id}-error` : ''].filter(Boolean).join(' ') || undefined,
})

/** What a failed invitation means to the person who sent it. */
function describeInviteFailure(error: unknown): { fields: FieldErrors; banner: string } {
  const fields = formFieldErrors(fieldErrors(error))
  if (Object.keys(fields).length > 0) return { fields, banner: '' }

  if (error instanceof ApiError && error.code === 'ALREADY_EXISTS') {
    return {
      fields: {
        email:
          'Someone with this email already has an account. If they have not activated it yet, find them under "Waiting to activate" and resend the invitation.',
      },
      banner: '',
    }
  }
  return { fields: {}, banner: userMessage(error, 'The invitation could not be sent. Try again.') }
}

type Prepared =
  | { ok: false; errors: FieldErrors }
  | { ok: true; fingerprint: string; send: (idempotencyKey: string) => Promise<InviteResult> }

export default function InviteStaffPage() {
  const { focusAreas } = useApp()
  const can = useCan()
  const mayInviteParalegal = can({ all: ['onboard_paralegals'] })
  const mayInviteSupervisor = can({ all: ['manage_supervisors'] })
  const mayAssignFocus = can({ all: ['manage_paralegal_focus'] })
  const mayViewStaff = can({ all: ['view_staff'] })

  const [role, setRole] = useState<StaffRole>(mayInviteParalegal ? 'paralegal' : 'supervisor')
  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [focusAreaIds, setFocusAreaIds] = useState<string[]>([])
  const [title, setTitle] = useState('')
  const [preset, setPreset] = useState<SupervisorPreset>(DEFAULT_SUPERVISOR_PRESET)

  const [errors, setErrors] = useState<FieldErrors>({})
  const [banner, setBanner] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [last, setLast] = useState<InviteResult | null>(null)
  const [recent, setRecent] = useState<InviteResult[]>([])
  const [listVersion, setListVersion] = useState(0)

  // One key per invitation until it succeeds (see createIdempotencyKeeper): a double click or a retry
  // after a lost answer creates ONE account. Editing the form before retrying makes a new key.
  const [keys] = useState(() => createIdempotencyKeeper())
  // State only updates on the next render, so a fast double click needs a flag that is immediate.
  const sending = useRef(false)
  const formRef = useRef<HTMLFormElement>(null)
  const resultRef = useRef<HTMLDivElement>(null)

  // After a failed check, move to the first field that needs attention.
  useEffect(() => {
    if (Object.keys(errors).length > 0) formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus()
  }, [errors])
  // After sending, move to the result so a screen reader announces it.
  useEffect(() => {
    if (last) resultRef.current?.focus()
  }, [last])

  /** Check the form for the chosen role. Each branch keeps its own body type, so nothing is cast. */
  function prepare(): Prepared {
    if (role === 'paralegal') {
      const checked = validateParalegalInvite({ fullName, email, focusAreaIds }, { mayAssignFocus })
      const body = checked.body
      if (!body) return { ok: false, errors: checked.errors }
      return {
        ok: true,
        fingerprint: `paralegal:${JSON.stringify(body)}`,
        send: (key) => invitationsApi.inviteParalegal(body, key),
      }
    }

    const checked = validateSupervisorInvite({ fullName, email, title, preset })
    const body = checked.body
    if (!body) return { ok: false, errors: checked.errors }
    return {
      ok: true,
      fingerprint: `supervisor:${JSON.stringify(body)}`,
      send: (key) => invitationsApi.inviteSupervisor(body, key),
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (sending.current) return

    const prepared = prepare()
    if (!prepared.ok) {
      setErrors(prepared.errors)
      setBanner('')
      return
    }

    sending.current = true
    setSubmitting(true)
    setErrors({})
    setBanner('')

    try {
      // Same request, same key (a retry); an edited request, a new one (see the keeper).
      const result = await prepared.send(keys.current(prepared.fingerprint))
      keys.done() // the next invitation is a new thing

      setLast(result)
      setRecent((prev) => [result, ...prev.filter((r) => r.person.id !== result.person.id)])
      setListVersion((v) => v + 1)
      setFullName('')
      setEmail('')
      setFocusAreaIds([])
      setTitle('')
      setPreset(DEFAULT_SUPERVISOR_PRESET)
    } catch (error) {
      if (isApiError(error) && error.kind === 'idempotency_key_reused') keys.done()
      const failure = describeInviteFailure(error)
      setErrors(failure.fields)
      setBanner(failure.banner)
    } finally {
      sending.current = false
      setSubmitting(false)
    }
  }

  const canResend = (r: StaffRole) => (r === 'paralegal' ? mayInviteParalegal : mayInviteSupervisor)
  const showToggle = mayInviteParalegal && mayInviteSupervisor

  return (
    <div className="mx-auto max-w-[760px]">
      <h1 className="text-[34px] phone:text-[26px]">Invite staff</h1>
      <p className="mt-1 mb-6 text-mute">
        We email them a one-time link and they choose their own password: you never see it. If the link
        expires or gets lost, resend it from the list below. You can send up to 30 invitations an hour.
      </p>

      {last && (
        <div
          ref={resultRef}
          tabIndex={-1}
          role="status"
          className={`mb-6 rounded-[16px] border p-4 outline-none ${last.emailSent ? 'border-ok/40 bg-ok-soft' : 'border-warn/40 bg-warn-soft'}`}
        >
          {last.emailSent ? (
            <p>
              <b>Invitation sent.</b> {last.person.fullName} will get an email at {last.person.email} with a link
              to choose a password.
            </p>
          ) : (
            <div className="space-y-3">
              <p>
                <b>The account for {last.person.fullName} was created, but the email could not be delivered.</b>{' '}
                Send the invitation again; nothing else is needed.
              </p>
              {canResend(last.person.role) && <ResendButton person={last.person} />}
            </div>
          )}
          <Button className="mt-3" onClick={() => setLast(null)}>
            Invite someone else
          </Button>
        </div>
      )}

      <section aria-labelledby="invite-heading" className="rounded-[16px] border border-line bg-surface p-5 phone:p-4">
        <h2 id="invite-heading" className="mb-4 text-[22px]">
          {showToggle ? 'Who are you inviting?' : role === 'paralegal' ? 'Invite a paralegal' : 'Invite a supervisor'}
        </h2>

        {showToggle && (
          <div role="group" aria-label="Role" className="mb-5 flex gap-2">
            {(['paralegal', 'supervisor'] as const).map((r) => (
              <button
                key={r}
                type="button"
                aria-pressed={role === r}
                disabled={submitting}
                onClick={() => {
                  setRole(r)
                  setErrors({})
                  setBanner('')
                }}
                className="rounded-full border border-mute/50 bg-surface px-[22px] py-2 hover:border-brand aria-pressed:border-primary aria-pressed:bg-primary aria-pressed:font-semibold aria-pressed:text-white disabled:opacity-60"
              >
                {r === 'paralegal' ? 'Paralegal' : 'Supervisor'}
              </button>
            ))}
          </div>
        )}

        <form ref={formRef} onSubmit={handleSubmit} noValidate aria-busy={submitting} className="space-y-4">
          <Field id="invite-name" label="Full name" error={errors.full_name}>
            <input
              id="invite-name"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              autoComplete="off"
              maxLength={INVITE_LIMITS.nameMax}
              disabled={submitting}
              className={`${INPUT} ${errors.full_name ? 'border-bad' : 'border-line'}`}
              {...describe('invite-name', false, errors.full_name)}
            />
          </Field>

          <Field id="invite-email" label="Email address" hint="The invitation is sent here." error={errors.email}>
            <input
              id="invite-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="off"
              autoCapitalize="none"
              maxLength={INVITE_LIMITS.emailMax}
              disabled={submitting}
              className={`${INPUT} ${errors.email ? 'border-bad' : 'border-line'}`}
              {...describe('invite-email', true, errors.email)}
            />
          </Field>

          {role === 'paralegal' ? (
            <fieldset disabled={submitting} className="min-w-0" aria-describedby="invite-focus-hint">
              <legend className="mb-1.5 text-sm font-medium">Focus areas (optional)</legend>
              {mayAssignFocus ? (
                focusAreas.length > 0 ? (
                  <div className="flex flex-wrap gap-x-5 gap-y-2">
                    {focusAreas.map((area) => (
                      <label key={area.id} className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          checked={focusAreaIds.includes(area.id)}
                          onChange={(e) =>
                            setFocusAreaIds((ids) => (e.target.checked ? [...ids, area.id] : ids.filter((id) => id !== area.id)))
                          }
                          className="size-4 accent-primary"
                        />
                        {area.name}
                      </label>
                    ))}
                  </div>
                ) : (
                  <p className="text-sm text-mute">There are no focus areas to choose from yet.</p>
                )
              ) : (
                <p className="text-sm text-mute">
                  Assigning focus areas needs a permission you do not have. Someone who has it can do it
                  after they activate.
                </p>
              )}
              <p id="invite-focus-hint" className="mt-1 text-xs text-mute">
                A paralegal with no focus area sees no cases until one is assigned.
              </p>
              {errors.focus_area_ids && (
                <p role="alert" className="mt-1 text-sm text-bad">
                  {errors.focus_area_ids}
                </p>
              )}
            </fieldset>
          ) : (
            <>
              <Field id="invite-title" label="Title" hint="A label such as Team Lead. It grants nothing by itself." error={errors.title}>
                <input
                  id="invite-title"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  autoComplete="off"
                  maxLength={INVITE_LIMITS.titleMax}
                  disabled={submitting}
                  className={`${INPUT} ${errors.title ? 'border-bad' : 'border-line'}`}
                  {...describe('invite-title', true, errors.title)}
                />
              </Field>

              <fieldset disabled={submitting} className="min-w-0">
                <legend className="mb-1.5 text-sm font-medium">What may they do?</legend>
                <div className="space-y-2">
                  {SUPERVISOR_PRESETS.map((option) => (
                    <label key={option.value} className="flex items-start gap-2.5">
                      <input
                        type="radio"
                        name="invite-preset"
                        value={option.value}
                        checked={preset === option.value}
                        onChange={() => setPreset(option.value)}
                        className="mt-1 size-4 accent-primary"
                      />
                      <span>
                        <b>{option.label}</b>
                        <span className="block text-sm text-mute">{option.description}</span>
                      </span>
                    </label>
                  ))}
                </div>
                <p className="mt-1 text-xs text-mute">You cannot give someone a permission you do not hold yourself.</p>
                {errors.preset && (
                  <p role="alert" className="mt-1 text-sm text-bad">
                    {errors.preset}
                  </p>
                )}
              </fieldset>
            </>
          )}

          {banner && (
            <div role="alert" className="rounded-[14px] border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-800">
              {banner}
            </div>
          )}

          <Button type="submit" variant="primary" disabled={submitting} className="w-full">
            {submitting ? 'Sending invitation...' : 'Send invitation'}
          </Button>
        </form>
      </section>

      <WaitingToActivate canList={mayViewStaff} recent={recent} version={listVersion} canResend={canResend} />
    </div>
  )
}
