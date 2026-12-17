/**
 * What the invitation forms collect and the limits the backend's OpenAPI document gives them
 * (`POST /staff/paralegals`, `POST /staff/supervisors`, `POST /auth/accept-invite`). Pure (no React),
 * so it is unit-tested. This is a convenience that saves a round trip: the server validates the same
 * rules and its `400 VALIDATION_ERROR` details are shown on the fields when it disagrees.
 */

export const INVITE_LIMITS = {
  nameMin: 2,
  nameMax: 255,
  emailMax: 254,
  titleMin: 2,
  titleMax: 100,
  focusAreasMax: 20,
} as const

/** `token` of `POST /auth/accept-invite`: "minLength 16, maxLength 512". */
export const INVITE_TOKEN_MIN_LENGTH = 16
export const INVITE_TOKEN_MAX_LENGTH = 512

/** A token the endpoint could even consider. Anything else is a bad link: don't ask the server. */
export function isPlausibleInviteToken(token: unknown): token is string {
  return (
    typeof token === 'string' &&
    token.length >= INVITE_TOKEN_MIN_LENGTH &&
    token.length <= INVITE_TOKEN_MAX_LENGTH &&
    !/\s/.test(token)
  )
}

/** `preset` of `POST /staff/supervisors`: what a new supervisor may do. */
export const SUPERVISOR_PRESETS = [
  {
    value: 'supervisor_standard',
    label: 'Standard',
    description: 'Everything except managing other supervisors.',
  },
  {
    value: 'supervisor_full',
    label: 'Full',
    description: 'Everything, including managing other supervisors.',
  },
] as const

export type SupervisorPreset = (typeof SUPERVISOR_PRESETS)[number]['value']

export const DEFAULT_SUPERVISOR_PRESET: SupervisorPreset = 'supervisor_standard'

/** Request bodies, with the documented field names. */
export interface ParalegalInviteBody {
  full_name: string
  email: string
  focus_area_ids?: string[]
}

export interface SupervisorInviteBody {
  full_name: string
  email: string
  title: string
  preset: SupervisorPreset
}

/** Keyed by the API's own field names, so the server's `details` and ours land on the same fields. */
export type FieldErrors = Partial<Record<string, string>>

/** Not a full RFC check (the server does that): something@something.tld, no spaces. */
export function looksLikeEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)
}

function checkName(raw: string, errors: FieldErrors): string {
  const fullName = raw.trim()
  if (fullName.length < INVITE_LIMITS.nameMin) errors.full_name = `Enter the person's full name (at least ${INVITE_LIMITS.nameMin} characters).`
  else if (fullName.length > INVITE_LIMITS.nameMax) errors.full_name = `Use at most ${INVITE_LIMITS.nameMax} characters.`
  return fullName
}

function checkEmail(raw: string, errors: FieldErrors): string {
  const email = raw.trim()
  if (email === '') errors.email = 'Enter their email address: the invitation is sent there.'
  else if (email.length > INVITE_LIMITS.emailMax) errors.email = `Use at most ${INVITE_LIMITS.emailMax} characters.`
  else if (!looksLikeEmail(email)) errors.email = 'Enter a valid email address, like name@organisation.org.'
  return email
}

export interface Validated<Body> {
  errors: FieldErrors
  /** The body to send; `null` while there are errors. */
  body: Body | null
}

export function validateParalegalInvite(
  input: { fullName: string; email: string; focusAreaIds: readonly string[] },
  options: { mayAssignFocus: boolean },
): Validated<ParalegalInviteBody> {
  const errors: FieldErrors = {}
  const full_name = checkName(input.fullName, errors)
  const email = checkEmail(input.email, errors)
  const focusAreaIds = [...new Set(input.focusAreaIds)]

  if (focusAreaIds.length > INVITE_LIMITS.focusAreasMax) {
    errors.focus_area_ids = `Choose at most ${INVITE_LIMITS.focusAreasMax} focus areas.`
  } else if (focusAreaIds.length > 0 && !options.mayAssignFocus) {
    // The API: a non-empty `focus_area_ids` also needs `manage_paralegal_focus`.
    errors.focus_area_ids = "You don't have permission to assign focus areas."
  }

  if (Object.keys(errors).length > 0) return { errors, body: null }
  return { errors, body: focusAreaIds.length > 0 ? { full_name, email, focus_area_ids: focusAreaIds } : { full_name, email } }
}

export function validateSupervisorInvite(input: {
  fullName: string
  email: string
  title: string
  preset: string
}): Validated<SupervisorInviteBody> {
  const errors: FieldErrors = {}
  const full_name = checkName(input.fullName, errors)
  const email = checkEmail(input.email, errors)

  const title = input.title.trim()
  if (title.length < INVITE_LIMITS.titleMin) errors.title = `Enter their title, such as Team Lead (at least ${INVITE_LIMITS.titleMin} characters).`
  else if (title.length > INVITE_LIMITS.titleMax) errors.title = `Use at most ${INVITE_LIMITS.titleMax} characters.`

  const preset = SUPERVISOR_PRESETS.find((p) => p.value === input.preset)?.value
  if (!preset) errors.preset = 'Choose what they may do.'

  if (Object.keys(errors).length > 0 || !preset) return { errors, body: null }
  return { errors, body: { full_name, email, title, preset } }
}

/**
 * Put the server's `details` on the form's fields. The API names a list item `focus_area_ids.3`;
 * the form has one field for the list, so that becomes `focus_area_ids`.
 */
export function formFieldErrors(serverErrors: Readonly<Record<string, string>>): FieldErrors {
  const out: FieldErrors = {}
  for (const [field, message] of Object.entries(serverErrors)) {
    out[field.replace(/\.\d+$/, '')] ??= message
  }
  return out
}
