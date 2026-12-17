import Pill from '../../../component/Pill'
import { statusLabel, statusTone } from '../../../forms/staff'
import type { StaffMember } from '../../../services/staff'

/**
 * The account's state in words: Active / Suspended, plus "Waiting to activate" while an invitation
 * has not been accepted (`activated: false`). `activated: null` means "could not be checked": nothing
 * is claimed.
 */
export default function StatusPills({ member }: { member: Pick<StaffMember, 'status' | 'activated'> }) {
  return (
    <span className="inline-flex flex-wrap items-center gap-1.5">
      <Pill tone={statusTone(member.status)}>{statusLabel(member.status)}</Pill>
      {member.activated === false && <Pill tone="w">Waiting to activate</Pill>}
    </span>
  )
}
