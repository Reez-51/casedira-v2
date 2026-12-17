import type { Abilities } from '../../../../forms/staff'
import type { StaffMember } from '../../../../services/staff'

/** What every section of a person's page gets. */
export interface SectionProps {
  member: StaffMember
  /** What the signed-in person may do to this person (hide what is not allowed; the server still decides). */
  abilities: Abilities
  /**
   * Something changed on the server. Pass the person when the answer carried one (it is shown at once),
   * and the page asks again either way.
   */
  onChanged: (next?: StaffMember) => void
}
