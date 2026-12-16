/**
 * Who may open which screen. Pure: no React, no imports, so the unit tests run it as is.
 *
 * The backend's OpenAPI document is the source of truth (`components.schemas.Permission`):
 * what a person may do is the `permissions` object on their profile (`GET /auth/me`), never
 * their role or title ("Director" is only a label). The server and the database enforce the
 * same rules, so everything here is a convenience: it decides what to show, not what is allowed.
 */

/** The 16 keys of the backend's `PermissionSet`. A key that is missing or not `true` is not granted. */
export const PERMISSIONS = [
  'view_staff',
  'onboard_paralegals',
  'edit_paralegals',
  'manage_paralegal_status',
  'manage_paralegal_focus',
  'manage_supervisors',
  'manage_focus_areas',
  'view_all_cases',
  'view_focus_cases',
  'create_cases',
  'edit_cases',
  'assign_cases',
  'view_case_submissions',
  'manage_case_submissions',
  'view_paralegal_applications',
  'manage_paralegal_applications',
] as const

export type Permission = (typeof PERMISSIONS)[number]

/**
 * What a screen needs. Leave it out for "any signed-in staff member": several screens (the case
 * list, tasks) are open to everyone because the SERVER decides which rows a person may see.
 */
export interface Access {
  /** At least one of these. */
  any?: readonly Permission[]
  /** Every one of these. */
  all?: readonly Permission[]
  /**
   * Also allowed when this URL param is the signed-in person's own id. For `GET /staff/{id}`:
   * "needs view_staff, except that anyone may read their own". Only meaningful next to a rule.
   */
  orOwn?: string
}

export interface Person {
  id: string
  permissions?: Readonly<Record<string, boolean | undefined>> | null
}

/** Decides whether `person` may open a screen that needs `access`. `params` are the route's URL params. */
export function can(
  person: Person | null | undefined,
  access?: Access,
  params: Readonly<Record<string, string | undefined>> = {},
): boolean {
  if (!person) return false
  if (!access) return true

  const granted = person.permissions ?? {}
  const has = (key: Permission) => granted[key] === true

  if (access.orOwn !== undefined && params[access.orOwn] === person.id) return true

  const hasRule = access.all !== undefined || access.any !== undefined
  // An access with only `orOwn` and nobody's own id in the URL is a rule nobody satisfies.
  if (!hasRule) return access.orOwn === undefined

  // An empty list is a mistake in the route map, and a mistake must not open a screen: it denies.
  if (access.all && (access.all.length === 0 || !access.all.every(has))) return false
  if (access.any && !access.any.some(has)) return false
  return true
}

/** "view_staff" or "manage_supervisors": the keys a screen asks for, for the "no access" page. */
export function describeAccess(access?: Access): string {
  if (!access) return ''
  const parts: string[] = []
  if (access.all?.length) parts.push(access.all.join(' + '))
  if (access.any?.length) parts.push(access.any.join(' or '))
  return parts.join(', and ')
}
