import { useState } from 'react'
import { abilitiesOf } from '../../../../forms/staff'
import type { StaffMember } from '../../../../services/staff'
import { useApp } from '../../../../state/AppContext'
import DetailsSection from './DetailsSection'
import FocusSection from './FocusSection'
import InvitationSection from './InvitationSection'
import MemberHistory from './MemberHistory'
import PermissionsSection from './PermissionsSection'
import RoleSection from './RoleSection'
import StatusSection from './StatusSection'

/**
 * Everything on a person's page, one card per thing, each shown only to someone the rules allow
 * (`abilitiesOf`; the server enforces the same rules and its refusal is shown where it happens).
 */
export default function MemberProfile({ member, onChanged }: { member: StaffMember; onChanged: (next?: StaffMember) => void }) {
  const { user, refreshUser } = useApp()
  const abilities = abilitiesOf(user, member)
  const seesStaff = user?.permissions?.view_staff === true
  // Goes up after each change, so the "recent changes" list reads again.
  const [version, setVersion] = useState(0)

  const changed = (next?: StaffMember) => {
    setVersion((n) => n + 1)
    // Their own name or title shows in the top bar: read it again.
    if (abilities.isSelf) refreshUser()
    onChanged(next)
  }
  const section = { member, abilities, onChanged: changed }

  // Why the access controls are missing, when it is a rule and not a missing permission.
  const holdsAccessPowers = user?.permissions?.manage_supervisors === true || user?.permissions?.manage_paralegal_status === true
  const lockNote =
    seesStaff && holdsAccessPowers && abilities.lock === 'self'
      ? 'This is your own account. Nobody can change their own status, role or permissions: ask another supervisor.'
      : seesStaff && holdsAccessPowers && abilities.lock === 'director'
        ? 'The Director is protected: nobody else can suspend, demote, rename or change the permissions of the Director.'
        : ''

  return (
    <>
      <DetailsSection {...section} />
      {lockNote && (
        <p role="note" className="mt-3 rounded-[12px] border border-line bg-soft px-4 py-3 text-sm text-mute">
          {lockNote}
        </p>
      )}
      {member.activated === false && <InvitationSection {...section} />}
      {abilities.changeStatus && <StatusSection {...section} />}
      {abilities.changeRole && <RoleSection {...section} />}
      <PermissionsSection {...section} />
      {member.role === 'paralegal' && <FocusSection {...section} />}
      {seesStaff && <MemberHistory member={member} version={version} />}
    </>
  )
}
