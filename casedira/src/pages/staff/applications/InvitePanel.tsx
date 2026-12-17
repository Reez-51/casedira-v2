import { useEffect, useRef, useState } from 'react'
import Button from '../../../component/Button'
import { FormError } from '../../../component/feedback/StateViews'
import { buildInviteBody } from '../../../forms/applications'
import { useAction } from '../../../hooks/useAction'
import { createIdempotencyKeeper, isApiError, userMessage } from '../../../http'
import type { Application, InviteApplicantBody, InviteApplicantResult } from '../../../services/applications'
import { applicationsApi } from '../../../services/applicationsApi'

/**
 * "Invite as paralegal" (`POST /applications/{id}/invite`; needs manage_paralegal_applications AND
 * onboard_paralegals). It is the deliberate second step after accepting, and it SENDS A REAL EMAIL to the
 * applicant, so it asks first and says so. One idempotency key is held for the attempt: a double click,
 * or a retry after a lost answer, sends ONE invitation.
 */
export default function InvitePanel({
  application: a,
  mayAssignFocus,
  onInvited,
  onStale,
  disabled,
}: {
  application: Application
  /** The person holds manage_paralegal_focus: without it the server refuses `assign_focus_areas: true`. */
  mayAssignFocus: boolean
  onInvited: (result: InviteApplicantResult) => void
  /** The server said the application is not in the state we thought (409), in these words: the page reloads it. */
  onStale: (message: string) => void
  disabled: boolean
}) {
  const [keys] = useState(() => createIdempotencyKeeper())
  const [confirming, setConfirming] = useState(false)
  const [assign, setAssign] = useState(true)
  const boxRef = useRef<HTMLDivElement>(null)

  const action = useAction(async (body: InviteApplicantBody) => {
    try {
      // The same attempt keeps its key; a different body (the box ticked or not) is a new attempt.
      const result = await applicationsApi.invite(a.id, body, keys.current(`${a.id}:${JSON.stringify(body)}`))
      keys.done()
      return result
    } catch (error) {
      if (isApiError(error) && error.kind === 'idempotency_key_reused') keys.done()
      if (isApiError(error) && error.kind === 'conflict') onStale(userMessage(error))
      throw error
    }
  })

  // Opening the question moves the reader to it.
  useEffect(() => {
    if (confirming) boxRef.current?.focus()
  }, [confirming])

  const activeAreas = a.focus_areas.filter((f) => f.active)

  async function send() {
    const body = buildInviteBody({ mayAssignFocus, assignFocusAreas: assign && activeAreas.length > 0 })
    const result = await action.run(body)
    if (result) {
      setConfirming(false)
      onInvited(result)
    }
  }

  if (!confirming) {
    return (
      <div className="space-y-3">
        <p className="text-sm">
          The application is accepted. Inviting {a.full_name || 'the applicant'} creates their paralegal account and emails them a link to
          choose a password.
        </p>
        <Button
          variant="primary"
          disabled={disabled}
          onClick={() => {
            action.reset()
            setConfirming(true)
          }}
          className="phone:w-full"
        >
          Invite as paralegal…
        </Button>
      </div>
    )
  }

  return (
    <div ref={boxRef} tabIndex={-1} role="group" aria-labelledby="invite-title" aria-busy={action.pending} className="space-y-3.5 outline-none">
      <h3 id="invite-title" className="font-semibold">
        Send the invitation?
      </h3>
      <p className="rounded-[10px] border border-warn/40 bg-warn-soft px-3 py-2 text-sm">
        <b>An invitation email will be sent to {a.email || 'the applicant'}.</b> It holds a one-time link, and they choose their own password:
        you never see it. The paralegal account is created now, from their name and email. An applicant can be invited only once.
      </p>

      {activeAreas.length > 0 &&
        (mayAssignFocus ? (
          <label className="flex items-start gap-2.5 text-sm">
            <input
              type="checkbox"
              checked={assign}
              onChange={(e) => setAssign(e.target.checked)}
              disabled={action.pending}
              className="mt-0.5 size-4 accent-primary"
            />
            <span>Also give them the focus areas they chose that are still in use: {activeAreas.map((f) => f.name).join(', ')}.</span>
          </label>
        ) : (
          <p className="text-sm text-mute">
            Their focus areas will not be assigned: that needs a permission you do not have. Someone who has it can assign them later.
          </p>
        ))}

      <FormError>{action.error}</FormError>

      <div className="flex flex-wrap gap-2">
        <Button variant="primary" onClick={send} disabled={action.pending || disabled} className="phone:w-full">
          {action.pending ? 'Sending invitation…' : 'Yes, send the invitation'}
        </Button>
        <Button onClick={() => setConfirming(false)} disabled={action.pending} className="phone:w-full">
          Cancel
        </Button>
      </div>
    </div>
  )
}
