import { ResendButton } from '../../../../component/InvitationList'
import type { InvitedPerson } from '../../../../services/invitations'
import Section from '../Section'
import type { SectionProps } from './types'

/**
 * Shown while `activated` is `false`: the person was invited and has not chosen a password. "Resend
 * invitation" (`POST /staff/{id}/resend-invite`) needs onboard_paralegals for a paralegal or
 * manage_supervisors for a supervisor, and the API refuses (409) once they have activated or if the
 * account is suspended.
 */
export default function InvitationSection({ member, abilities, onChanged }: SectionProps) {
  const person: InvitedPerson | null =
    member.role === 'paralegal' || member.role === 'supervisor'
      ? { id: member.id, email: member.email, fullName: member.fullName, role: member.role, title: member.title, status: member.status, activated: false }
      : null

  return (
    <Section id="invitation" title="Invitation" description={`${member.fullName} was invited but has not chosen a password yet, so they cannot sign in.`}>
      {abilities.resendInvite && person ? (
        <>
          <p className="mb-3 text-sm text-mute">If the first link expired or was lost, send a new one by email. They choose their own password: you never see it.</p>
          <ResendButton person={person} onOutOfDate={() => onChanged()} />
        </>
      ) : member.status === 'suspended' ? (
        <p className="text-sm text-mute">The account is suspended, so a new invitation cannot be sent. Reactivate it first.</p>
      ) : (
        <p className="text-sm text-mute">You do not have permission to resend this invitation.</p>
      )}
    </Section>
  )
}
