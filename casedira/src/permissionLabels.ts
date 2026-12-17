/**
 * Plain-language names for the backend's 16 permission keys (the `permissions` object of `GET /auth/me`),
 * for screens that show what a person may do. Pure. The keys themselves live in `permissions.ts`; this
 * file only words them, so a key with no wording here still shows (as its own key) instead of vanishing.
 */
import type { Permission } from './permissions.ts'

export const PERMISSION_LABELS: Readonly<Record<Permission, string>> = {
  view_staff: 'See the team and staff profiles',
  onboard_paralegals: 'Invite paralegals',
  edit_paralegals: 'Edit paralegal profiles',
  manage_paralegal_status: 'Suspend or reactivate paralegals',
  manage_paralegal_focus: 'Choose the focus areas of paralegals',
  manage_supervisors: 'Invite and manage supervisors',
  manage_focus_areas: 'Create and edit focus areas',
  view_all_cases: 'See every case',
  view_focus_cases: 'See the cases in their own focus areas',
  create_cases: 'Open new cases',
  edit_cases: 'Edit cases',
  assign_cases: 'Assign cases to staff',
  view_case_submissions: 'See case submissions',
  manage_case_submissions: 'Triage case submissions',
  view_paralegal_applications: 'See paralegal applications',
  manage_paralegal_applications: 'Review paralegal applications',
}

/** The wording for any key (an unknown one is shown as itself, readable). */
export function permissionLabel(key: string): string {
  return (PERMISSION_LABELS as Record<string, string | undefined>)[key] ?? key.replaceAll('_', ' ')
}
