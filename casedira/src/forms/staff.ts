/**
 * The rules of the team screens (staff list, staff history, one person's page). Pure: no React, no
 * network, so they are unit-tested. The backend's OpenAPI document is the source for every limit and
 * for who may do what (`GET /staff`, `PATCH /staff/{id}`, `.../status`, `.../permissions`, `.../role`,
 * `.../focus-areas`, `GET /staff/history`). The server enforces all of it: this only decides what to
 * show, and saves a round trip when the input is plainly wrong.
 */
import { titleCase } from '../format.ts'
import { PERMISSIONS, type Permission } from '../permissions.ts'
import { SUPERVISOR_PRESETS, type FieldErrors, type SupervisorPreset } from './invite.ts'

export type { FieldErrors, SupervisorPreset } from './invite.ts'
export { DEFAULT_SUPERVISOR_PRESET, SUPERVISOR_PRESETS } from './invite.ts'

export const STAFF_LIMITS = {
  nameMin: 2,
  nameMax: 255,
  titleMin: 2,
  titleMax: 100,
  /** `PUT /staff/{id}/focus-areas`: "At most 20, no duplicates". */
  focusAreasMax: 20,
  /** `GET /staff`: `q` "at least 2 characters", at most 100. */
  searchMin: 2,
  searchMax: 100,
} as const

/** How many rows to ask for per page (the API default; at most 100). */
export const STAFF_PAGE_SIZE = 20

/* ------------------------------------------------------------------ wording */

const ROLE_LABELS: Readonly<Record<string, string>> = { supervisor: 'Supervisor', paralegal: 'Paralegal' }
const STATUS_LABELS: Readonly<Record<string, string>> = { active: 'Active', suspended: 'Suspended' }

/** "Paralegal" / "Supervisor"; a role this app does not know is shown as its own words. */
export const roleLabel = (role: string): string => ROLE_LABELS[role] ?? titleCase(role)
export const statusLabel = (status: string): string => STATUS_LABELS[status] ?? titleCase(status)

/** The `Pill` tone for an account status. Anything unknown is neutral. */
export const statusTone = (status: string): 'ok' | 'b' | '' => (status === 'active' ? 'ok' : status === 'suspended' ? 'b' : '')

/* ------------------------------------------------------------------ search */

/**
 * The `q` to send to `GET /staff`, or `undefined` when it is too short (the API refuses a 1-character
 * search with a 400, so a short term simply leaves the list unfiltered).
 */
export function searchTerm(raw: string): string | undefined {
  const term = raw.trim().slice(0, STAFF_LIMITS.searchMax).trim()
  return term.length >= STAFF_LIMITS.searchMin ? term : undefined
}

/* ------------------------------------------------------------------ permissions */

export interface PermissionInfo {
  key: Permission
  /** A short, plain-language name. */
  label: string
  /** What it lets a person do, from the API's operation descriptions. */
  help: string
}

export interface PermissionGroup {
  title: string
  items: readonly PermissionInfo[]
}

/**
 * The 16 documented keys (`components.schemas.Permission`), grouped and worded for people. The
 * `help` lines paraphrase the operations that name each key; nothing here grants anything.
 */
export const PERMISSION_GROUPS: readonly PermissionGroup[] = [
  {
    title: 'The team',
    items: [
      { key: 'view_staff', label: 'See the team', help: "Open the staff list, anyone's profile and the staff history. Also shows colleagues' names on cases and tasks." },
      { key: 'onboard_paralegals', label: 'Invite paralegals', help: 'Invite new paralegals by email and resend their invitations.' },
      { key: 'edit_paralegals', label: "Edit paralegals' names and titles", help: "Change a paralegal's name or title." },
      { key: 'manage_paralegal_status', label: 'Suspend or reactivate paralegals', help: "Cut off a paralegal's access, or give it back. Nothing is deleted." },
      { key: 'manage_paralegal_focus', label: "Choose paralegals' focus areas", help: 'Decide which focus areas a paralegal covers (also needed to invite one with focus areas).' },
      {
        key: 'manage_supervisors',
        label: 'Manage supervisors and permissions',
        help: "Invite, edit and suspend supervisors, promote or demote people, and change anyone's permissions. The Full preset includes it; the Standard one does not.",
      },
    ],
  },
  {
    title: 'Cases',
    items: [
      { key: 'view_all_cases', label: 'See every case', help: 'See all cases, not only the ones they are assigned to or that are in their focus areas.' },
      { key: 'view_focus_cases', label: 'See cases in their focus areas', help: 'A paralegal sees the cases in the focus areas they cover.' },
      { key: 'create_cases', label: 'Open new cases', help: 'Open a case directly. They also need "See every case" to see it afterwards.' },
      { key: 'edit_cases', label: 'Edit cases', help: 'Change a case or its stage, add parties and documents. Without "See every case", only cases they are assigned to.' },
      { key: 'assign_cases', label: 'Choose who works on a case', help: 'Set the lead and the supporting paralegals of a case.' },
      { key: 'manage_focus_areas', label: 'Manage focus areas', help: 'Create focus areas, rename them, and retire or restore them.' },
    ],
  },
  {
    title: 'Public submissions and applications',
    items: [
      { key: 'view_case_submissions', label: 'See case submissions', help: 'Read what the public sent through the case-submission form.' },
      { key: 'manage_case_submissions', label: 'Triage case submissions', help: 'Change a submission\'s stage, conflict check and notes. With "Open new cases", turn an accepted one into a case.' },
      { key: 'view_paralegal_applications', label: 'See paralegal applications', help: 'Read applications to become a paralegal.' },
      { key: 'manage_paralegal_applications', label: 'Review paralegal applications', help: 'Move an application between stages and write notes. With "Invite paralegals", invite an accepted applicant.' },
    ],
  },
]

const PERMISSION_INFO: ReadonlyMap<string, PermissionInfo> = new Map(
  PERMISSION_GROUPS.flatMap((group) => group.items).map((item) => [item.key, item]),
)

/** The plain name of a key; a key this app does not know is shown as readable words, never dropped. */
export function permissionName(key: string): string {
  return PERMISSION_INFO.get(key)?.label ?? key.replaceAll('_', ' ')
}

/** Every one of the 16 keys, on or off. A key that is missing or not exactly `true` is off. */
export type PermissionDraft = Record<Permission, boolean>

export function permissionDraft(granted: Readonly<Record<string, boolean | undefined>> | null | undefined): PermissionDraft {
  const draft = {} as PermissionDraft
  for (const key of PERMISSIONS) draft[key] = granted?.[key] === true
  return draft
}

/**
 * The body of `PATCH /staff/{id}/permissions`. `permissions` is the COMPLETE list for the person
 * ("whatever is not true is off, so send the full set the screen shows"), so all 16 keys are sent.
 */
export function permissionsBody(draft: PermissionDraft): { permissions: PermissionDraft } {
  return { permissions: permissionDraft(draft) }
}

export interface PermissionChange {
  granted: Permission[]
  revoked: Permission[]
}

/** What saving would change, in the documented key order. */
export function diffPermissions(before: PermissionDraft, after: PermissionDraft): PermissionChange {
  return {
    granted: PERMISSIONS.filter((key) => after[key] && !before[key]),
    revoked: PERMISSIONS.filter((key) => !after[key] && before[key]),
  }
}

/**
 * May this checkbox be turned ON? "You cannot give a power you do not hold yourself" (403 FORBIDDEN),
 * so a key the signed-in person lacks is locked unless the other person already has it (leaving it as
 * it is, or putting it back, gives nothing new).
 */
export function mayGrant(
  viewerPermissions: Readonly<Record<string, boolean | undefined>> | null | undefined,
  key: Permission,
  before: PermissionDraft,
): boolean {
  return viewerPermissions?.[key] === true || before[key]
}

/** Powers that deserve a warning before they are handed out. */
export const SENSITIVE_PERMISSIONS: readonly Permission[] = ['manage_supervisors']

/* ------------------------------------------------------------------ who may do what */

export interface Viewer {
  id: string
  permissions?: Readonly<Record<string, boolean | undefined>> | null
}

export interface Subject {
  id: string
  role: string
  isDirector: boolean
  status: string
  activated: boolean | null
}

/** Why the access controls (status, role, permissions) are missing for someone, in the API's words. */
export type Lock = 'self' | 'director' | null

export interface Abilities {
  isSelf: boolean
  /** `PATCH /staff/{id}`: name and title. */
  editProfile: boolean
  /** `PATCH /staff/{id}/status`. */
  changeStatus: boolean
  /** `PATCH /staff/{id}/role`. */
  changeRole: boolean
  /** `PATCH /staff/{id}/permissions`. */
  changePermissions: boolean
  /** `PUT /staff/{id}/focus-areas`. */
  changeFocus: boolean
  /** `POST /staff/{id}/resend-invite` (the account is waiting to activate and is not suspended). */
  resendInvite: boolean
  /** Set when the access controls are missing because of a rule, not because of a missing permission. */
  lock: Lock
}

/**
 * What the signed-in person may do to `subject`, from the operation descriptions:
 *  - every change needs `view_staff` (the database must be able to see the person);
 *  - name/title: `edit_paralegals` for a paralegal, `manage_supervisors` for a supervisor;
 *  - status: `manage_paralegal_status` for a paralegal, `manage_supervisors` for a supervisor;
 *  - role and permissions: `manage_supervisors`;
 *  - focus areas: `manage_paralegal_focus`, and the person must be a paralegal;
 *  - nobody changes their OWN status, role or permissions; nobody changes the Director, except the
 *    Director their own name and title.
 * The server enforces the same rules (`403 FORBIDDEN`); this only hides what would be refused.
 */
export function abilitiesOf(viewer: Viewer | null | undefined, subject: Subject): Abilities {
  const holds = (key: Permission) => viewer?.permissions?.[key] === true
  const isSelf = !!viewer && viewer.id === subject.id
  const sees = holds('view_staff')
  const isParalegal = subject.role === 'paralegal'
  const isSupervisor = subject.role === 'supervisor'

  const lock: Lock = isSelf ? 'self' : subject.isDirector ? 'director' : null
  const mayManage = lock === null

  const profilePermission = isParalegal ? holds('edit_paralegals') : isSupervisor ? holds('manage_supervisors') : false
  const statusPermission = isParalegal ? holds('manage_paralegal_status') : isSupervisor ? holds('manage_supervisors') : false
  const invitePermission = isParalegal ? holds('onboard_paralegals') : isSupervisor ? holds('manage_supervisors') : false

  return {
    isSelf,
    // The Director may edit their own name and title (nobody else may touch the Director).
    editProfile: sees && profilePermission && (!subject.isDirector || isSelf),
    changeStatus: sees && statusPermission && mayManage,
    changeRole: sees && holds('manage_supervisors') && mayManage && (isParalegal || isSupervisor),
    changePermissions: sees && holds('manage_supervisors') && mayManage,
    changeFocus: sees && holds('manage_paralegal_focus') && isParalegal,
    resendInvite: subject.activated === false && subject.status === 'active' && invitePermission,
    lock,
  }
}

/* ------------------------------------------------------------------ edit the profile */

/** The fields of `PATCH /staff/{id}` that a form may send: only what changed. `title: null` clears it. */
export interface ProfileBody {
  full_name?: string
  title?: string | null
}

export interface ProfileCheck {
  errors: FieldErrors
  /** What to send: only the fields that differ. `null` while there are errors or when nothing changed. */
  body: ProfileBody | null
  unchanged: boolean
}

export function validateProfile(
  current: { fullName: string; title: string | null },
  form: { fullName: string; title: string },
): ProfileCheck {
  const errors: FieldErrors = {}
  const name = form.fullName.trim()
  const title = form.title.trim()

  if (name.length < STAFF_LIMITS.nameMin) errors.full_name = `Enter the full name (at least ${STAFF_LIMITS.nameMin} characters).`
  else if (name.length > STAFF_LIMITS.nameMax) errors.full_name = `Use at most ${STAFF_LIMITS.nameMax} characters.`

  // An empty title clears it (`title: null`); a title must otherwise be 2-100 characters.
  if (title !== '' && title.length < STAFF_LIMITS.titleMin) errors.title = `A title is at least ${STAFF_LIMITS.titleMin} characters, or leave it empty to remove it.`
  else if (title.length > STAFF_LIMITS.titleMax) errors.title = `Use at most ${STAFF_LIMITS.titleMax} characters.`

  if (Object.keys(errors).length > 0) return { errors, body: null, unchanged: false }

  const body: ProfileBody = {}
  if (name !== current.fullName) body.full_name = name
  const nextTitle = title === '' ? null : title
  if (nextTitle !== (current.title ?? null)) body.title = nextTitle

  if (Object.keys(body).length === 0) return { errors, body: null, unchanged: true }
  return { errors, body, unchanged: false }
}

/* ------------------------------------------------------------------ role */

/** `PATCH /staff/{id}/role`: promote ("`title` is required, `preset` defaults to standard") or demote ("send only `role`"). */
export type RoleBody =
  | { role: 'supervisor'; title: string; preset: SupervisorPreset }
  | { role: 'paralegal' }

export function validatePromotion(form: { title: string; preset: string }): { errors: FieldErrors; body: Extract<RoleBody, { role: 'supervisor' }> | null } {
  const errors: FieldErrors = {}
  const title = form.title.trim()
  if (title.length < STAFF_LIMITS.titleMin) errors.title = `Enter their title, such as Team Lead (at least ${STAFF_LIMITS.titleMin} characters).`
  else if (title.length > STAFF_LIMITS.titleMax) errors.title = `Use at most ${STAFF_LIMITS.titleMax} characters.`

  const preset = SUPERVISOR_PRESETS.find((p) => p.value === form.preset)?.value
  if (!preset) errors.preset = 'Choose what they may do.'

  if (Object.keys(errors).length > 0 || !preset) return { errors, body: null }
  return { errors, body: { role: 'supervisor', title, preset } }
}

export const DEMOTION_BODY: RoleBody = { role: 'paralegal' }

/* ------------------------------------------------------------------ focus areas */

/** The body of `PUT /staff/{id}/focus-areas`: the COMPLETE list, no duplicates, `[]` removes them all. */
export function focusAreasBody(ids: readonly string[]): { focus_area_ids: string[] } {
  return { focus_area_ids: [...new Set(ids)] }
}

/** A sentence when the choice breaks a documented rule, otherwise `null`. */
export function checkFocusSelection(ids: readonly string[]): string | null {
  if (new Set(ids).size > STAFF_LIMITS.focusAreasMax) return `Choose at most ${STAFF_LIMITS.focusAreasMax} focus areas.`
  return null
}

export function diffIds(before: readonly string[], after: readonly string[]): { added: string[]; removed: string[] } {
  const was = new Set(before)
  const now = new Set(after)
  return { added: [...now].filter((id) => !was.has(id)), removed: [...was].filter((id) => !now.has(id)) }
}

/* ------------------------------------------------------------------ the audit trail */

export const HISTORY_ACTIONS = ['created', 'status_changed', 'role_changed', 'permissions_changed', 'name_changed', 'title_changed'] as const
export type HistoryAction = (typeof HISTORY_ACTIONS)[number]

const ACTION_TITLES: Readonly<Record<HistoryAction, string>> = {
  created: 'Account created',
  status_changed: 'Status changed',
  role_changed: 'Role changed',
  permissions_changed: 'Permissions changed',
  name_changed: 'Name changed',
  title_changed: 'Title changed',
}

export const historyActionTitle = (action: string): string => (ACTION_TITLES as Record<string, string | undefined>)[action] ?? titleCase(action)

export interface HistoryText {
  title: string
  /** What changed, one plain sentence per line. */
  lines: string[]
}

const isRecord = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value)

function shown(action: string, value: unknown): string {
  if (typeof value !== 'string' || value === '') return typeof value === 'number' || typeof value === 'boolean' ? String(value) : 'none'
  if (action === 'status_changed') return statusLabel(value)
  if (action === 'role_changed') return roleLabel(value)
  return value
}

function keysOf(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : []
}

/**
 * One audit-trail entry in words. `details` by `action` (the API): `created` `{ role, title, is_director }`;
 * `status_changed`, `role_changed`, `name_changed`, `title_changed` `{ from, to }`; `permissions_changed`
 * `{ granted, revoked }`. A change type this app does not know still shows, with its plain values.
 */
export function describeHistory(action: string, details: unknown): HistoryText {
  const title = historyActionTitle(action)
  const d = isRecord(details) ? details : {}
  const lines: string[] = []

  switch (action) {
    case 'created': {
      if (typeof d.role === 'string') lines.push(`Created as a ${roleLabel(d.role).toLowerCase()}.`)
      if (typeof d.title === 'string' && d.title) lines.push(`Title: ${d.title}`)
      if (d.is_director === true) lines.push('This account is the Director.')
      break
    }
    case 'status_changed':
    case 'role_changed':
    case 'name_changed':
    case 'title_changed':
      lines.push(`From ${shown(action, d.from)} to ${shown(action, d.to)}`)
      break
    case 'permissions_changed': {
      const granted = keysOf(d.granted)
      const revoked = keysOf(d.revoked)
      if (granted.length > 0) lines.push(`Allowed: ${granted.map(permissionName).join(', ')}`)
      if (revoked.length > 0) lines.push(`No longer allowed: ${revoked.map(permissionName).join(', ')}`)
      break
    }
    default:
      // A change type this app does not know: show its simple values rather than hide it.
      for (const [key, value] of Object.entries(d).slice(0, 6)) {
        if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') lines.push(`${key.replaceAll('_', ' ')}: ${String(value)}`)
      }
  }
  return { title, lines }
}
