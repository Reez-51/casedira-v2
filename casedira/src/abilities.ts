/**
 * THE permission configuration: what a person needs in order to do each thing in the app. Pure (no
 * React), so the unit tests run it as is. The route map, the sidebar and every page's buttons read
 * this one table, so a screen and the controls on it cannot disagree.
 *
 * What exists, and nothing else. The backend's OpenAPI document is the source of truth: there are two
 * roles (`supervisor`, `paralegal`; `title` such as "Director" is a label that grants nothing) and 16
 * permission keys (`permissions.ts`, from `GET /auth/me`). What a person may do comes from the keys,
 * never from the role. The server enforces every rule below; this only decides what to show.
 *
 * The user's checklist (Create, View, Edit, Delete, Approve, Manage users, Manage settings, Export
 * data) does not map one to one onto this API. Read each `kind` below as the closest documented thing:
 *   - there is NO permission or endpoint for exporting data, nor for firm-wide settings: nothing here
 *     claims them (`/settings` is only the person's own read-only profile);
 *   - there is NO delete permission: the only DELETE in the API removes a party (under `editEveryCase`),
 *     and "removing" a document only hides it (`hideDocument`). Both ride on case-edit rights;
 *   - there is NO approve permission: accepting/declining a submission or application is
 *     `manage_case_submissions` / `manage_paralegal_applications` (`triageSubmission`, `reviewApplication`).
 * `docs/permissions.md` lists the gaps.
 */
import { can, type Access, type Person } from './permissions.ts'
import { permissionLabel } from './permissionLabels.ts'

/** The closest documented meaning of the checklist's verbs. */
export type AbilityKind = 'view' | 'create' | 'edit' | 'delete' | 'approve' | 'manage-users'

export interface Ability {
  kind: AbilityKind
  /** What the screen or control needs. */
  access: Access
  /** The documented operations that enforce it (`METHOD /path`). Never empty: no operation, no ability. */
  operations: readonly string[]
  /** What it is, in the words of a person (docs and tests; the sidebar words come from `permissionLabels.ts`). */
  summary: string
}

export const ABILITIES = {
  /* ---- opening screens ---- */
  openSubmissions: {
    kind: 'view',
    access: { any: ['view_case_submissions', 'manage_case_submissions'] },
    operations: ['GET /submissions', 'GET /submissions/{id}'],
    summary: 'See the case submissions that came in through the public form.',
  },
  openApplications: {
    kind: 'view',
    access: { any: ['view_paralegal_applications', 'manage_paralegal_applications'] },
    operations: ['GET /applications', 'GET /applications/{id}'],
    summary: 'See the paralegal applications.',
  },
  openStaff: {
    kind: 'view',
    access: { all: ['view_staff'] },
    operations: ['GET /staff', 'GET /staff/history', 'GET /staff/{id}'],
    summary: 'See the team, their profiles and the audit trail. (Anyone may read their own profile.)',
  },
  inviteStaff: {
    kind: 'manage-users',
    access: { any: ['onboard_paralegals', 'manage_supervisors'] },
    operations: ['POST /staff/paralegals', 'POST /staff/supervisors', 'POST /staff/{id}/resend-invite'],
    summary: 'Open the invitation screen and resend invitations.',
  },
  createCase: {
    kind: 'create',
    access: { all: ['create_cases', 'view_all_cases'] },
    operations: ['POST /cases'],
    summary: 'Open a new case.',
  },

  /* ---- doing things ---- */
  inviteParalegal: {
    kind: 'manage-users',
    access: { all: ['onboard_paralegals'] },
    operations: ['POST /staff/paralegals'],
    summary: 'Invite a paralegal.',
  },
  inviteSupervisor: {
    kind: 'manage-users',
    access: { all: ['manage_supervisors'] },
    operations: ['POST /staff/supervisors'],
    summary: 'Invite a supervisor.',
  },
  chooseFocusAreas: {
    kind: 'manage-users',
    access: { all: ['manage_paralegal_focus'] },
    operations: ['PUT /staff/{id}/focus-areas', 'POST /staff/paralegals', 'POST /applications/{id}/invite'],
    summary: 'Choose the focus areas of a paralegal.',
  },
  changeStaffAccess: {
    kind: 'manage-users',
    access: { any: ['manage_supervisors', 'manage_paralegal_status'] },
    operations: ['PATCH /staff/{id}/status', 'PATCH /staff/{id}/permissions', 'PATCH /staff/{id}/role'],
    summary: "Suspend or reactivate people, and change a person's role and permissions. Who may be changed depends on the person (see `forms/staff.ts`).",
  },
  manageFocusAreas: {
    kind: 'edit',
    access: { all: ['manage_focus_areas'] },
    operations: ['POST /focus-areas', 'PATCH /focus-areas/{id}'],
    summary: 'Create and edit focus areas (the list is open to every staff member).',
  },
  triageSubmission: {
    kind: 'approve',
    access: { all: ['manage_case_submissions'] },
    operations: ['PATCH /submissions/{id}'],
    summary: 'Move a submission through review (accept or decline it), record the conflict check, add notes.',
  },
  convertSubmission: {
    kind: 'approve',
    access: { all: ['manage_case_submissions', 'create_cases'] },
    operations: ['POST /submissions/{id}/convert'],
    summary: 'Turn an accepted submission into a case.',
  },
  reviewApplication: {
    kind: 'approve',
    access: { all: ['manage_paralegal_applications'] },
    operations: ['PATCH /applications/{id}'],
    summary: 'Move a paralegal application through review and add notes.',
  },
  inviteApplicant: {
    kind: 'approve',
    access: { all: ['manage_paralegal_applications', 'onboard_paralegals'] },
    operations: ['POST /applications/{id}/invite'],
    summary: 'Invite an applicant as a paralegal.',
  },
  assignCase: {
    kind: 'edit',
    access: { all: ['assign_cases'] },
    operations: ['PUT /cases/{id}/assignments'],
    summary: 'Choose who works on a case.',
  },

  /* ---- cases ---- */
  seeEveryCase: {
    kind: 'view',
    access: { all: ['view_all_cases'] },
    operations: ['GET /cases'],
    summary: 'See every case, not only the ones in your focus areas or assigned to you.',
  },
  editCase: {
    kind: 'edit',
    access: { all: ['edit_cases'] },
    operations: ['PATCH /cases/{id}'],
    summary: 'Change the details and the stage of a case: `mayEditCase()` adds "every case with view_all_cases, otherwise only one you are assigned to".',
  },
  editEveryCase: {
    kind: 'edit',
    access: { all: ['edit_cases', 'view_all_cases'] },
    operations: [
      'POST /cases/{id}/notes',
      'POST /cases/{id}/tasks',
      'PATCH /cases/{id}/tasks/{taskId}',
      'POST /cases/{id}/parties',
      'PATCH /cases/{id}/parties/{partyId}',
      'POST /cases/{id}/documents',
      'DELETE /cases/{id}/parties/{partyId}',
    ],
    summary:
      'Write on any case: notes, tasks, parties (removing one is the only DELETE in the API), documents. A paralegal assigned to the case may too (`mayWriteOnCase()`).',
  },
  hideDocument: {
    kind: 'delete',
    access: { all: ['edit_cases', 'view_all_cases'] },
    operations: ['POST /cases/{id}/documents/{docId}/remove'],
    summary: 'Hide a document ("removing" never deletes the file) and see the hidden ones. Unlike writing, a paralegal assigned to the case may NOT.',
  },
} as const satisfies Record<string, Ability>

export type AbilityName = keyof typeof ABILITIES

/** What `name` needs, for a route's `access` or a direct `can()`. */
export const accessOf = (name: AbilityName): Access => ABILITIES[name].access

/** May `person` do `name`? */
export const may = (person: Person | null | undefined, name: AbilityName): boolean => can(person, ABILITIES[name].access)

/* ------------------------------------------------------------------ rules that need the case */

/**
 * `PATCH /cases/{id}`: "needs `edit_cases` and a case you may edit: every case with `view_all_cases`,
 * otherwise only one you are assigned to".
 */
export function mayEditCase(person: Person | null | undefined, assignedToCase: boolean): boolean {
  return may(person, 'editCase') && (can(person, ABILITIES.seeEveryCase.access) || assignedToCase)
}

/**
 * Notes, tasks, parties, documents: "only a paralegal assigned to the case, or a supervisor with
 * `edit_cases` AND `view_all_cases`". (A person who is not signed in may do nothing.)
 */
export function mayWriteOnCase(person: Person | null | undefined, assignedToCase: boolean): boolean {
  if (!person) return false
  return assignedToCase || may(person, 'editEveryCase')
}

/* ------------------------------------------------------------------ the sidebar */

/** The two roles the backend has. Anything else is treated as neither. */
export type StaffRole = 'supervisor' | 'paralegal'

/**
 * What the sidebar does with an item, for the person looking at it:
 *   enabled   a link: the person holds what it needs;
 *   disabled  shown, greyed and not clickable, with the reason: the item belongs to their role's
 *             area, but their permissions don't include it;
 *   hidden    not shown: not part of their role's area, and they were not granted it.
 * An item with no `access` is for every signed-in staff member and is always `enabled`.
 */
export type NavState = 'enabled' | 'disabled' | 'hidden'

/**
 * `area` is the one role the item is FOR (`NavItem.area` in `routes.ts`); someone else is shown it only
 * when they were granted what it needs. The backend does not say which role an item is meant for: the
 * four supervisor areas (Staff, Invite staff, Submissions, Applications) follow its own wording
 * ("supervisors usually have it, paralegals do not") and are listed in `routes.ts`.
 */
export function navState(
  person: (Person & { role?: string | null }) | null | undefined,
  access: Access | undefined,
  area?: StaffRole,
): NavState {
  if (!person) return 'hidden'
  if (can(person, access)) return 'enabled'
  return area !== undefined && person.role === area ? 'disabled' : 'hidden'
}

/**
 * What an `access` needs, in words, for a tooltip or the "no access" page: "See the team and staff
 * profiles", "Invite paralegals or Invite and manage supervisors", "Open new cases and See every case".
 */
export function accessInWords(access?: Access, options: { keys?: boolean } = {}): string {
  if (!access) return ''
  const word = (key: string) => (options.keys ? `${permissionLabel(key)} (${key})` : permissionLabel(key))
  const parts: string[] = []
  if (access.all?.length) parts.push(access.all.map(word).join(' and '))
  if (access.any?.length) parts.push(access.any.map(word).join(' or '))
  return parts.join(', and ')
}
