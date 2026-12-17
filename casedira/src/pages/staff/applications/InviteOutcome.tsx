import type { ReactNode } from 'react'
import { SuccessNotice } from '../../../component/feedback/StateViews'
import { ResendButton } from '../../../component/InvitationList'
import type { Application, InviteApplicantResult } from '../../../services/applications'

/** A notice that something needs attention (not a failure: the account was made). */
function Attention({ children }: { children: ReactNode }) {
  return (
    <div role="status" className="space-y-2.5 rounded-[14px] border border-warn/40 bg-warn-soft px-4 py-3 text-sm">
      {children}
    </div>
  )
}

/**
 * What the invitation did, exactly as the server reports it: the account is made first, then the email is
 * sent, then the account is linked back to the application. Each of the three can be the part that failed.
 */
export default function InviteOutcome({ result, application }: { result: InviteApplicantResult; application: Application }) {
  const { user } = result
  const assigned = result.focus_area_ids.map((id) => application.focus_areas.find((f) => f.id === id)?.name).filter((n): n is string => !!n)
  const person = {
    id: user.id,
    email: user.email,
    fullName: user.full_name || user.email,
    role: user.role === 'supervisor' ? ('supervisor' as const) : ('paralegal' as const),
    title: user.title,
    status: user.status || 'active',
    activated: false,
  }

  return (
    <div className="space-y-3">
      {result.email_sent ? (
        <SuccessNotice>
          <b>Invitation sent.</b> {person.fullName} will get an email at {person.email} with a link to choose a password.
        </SuccessNotice>
      ) : (
        <Attention>
          <p>
            <b>The account for {person.fullName} was created, but the email could not be delivered.</b> Send the invitation again; nothing else is
            needed.
          </p>
          <ResendButton person={person} />
        </Attention>
      )}

      {!result.linked && (
        <Attention>
          <p>
            <b>The account was made, but it could not be linked back to this application.</b> Tell the technical team, and do not invite this
            person again.
          </p>
        </Attention>
      )}

      <p className="text-sm text-mute">
        {result.focus_area_ids.length === 0
          ? 'No focus areas were assigned. They can be assigned later.'
          : assigned.length > 0
            ? `Focus areas assigned: ${assigned.join(', ')}.`
            : `${result.focus_area_ids.length} focus area${result.focus_area_ids.length === 1 ? ' was' : 's were'} assigned.`}
      </p>
    </div>
  )
}
