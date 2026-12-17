/**
 * What the focus-area forms collect, and the limits the backend's OpenAPI document gives them
 * (`POST /focus-areas`, `PATCH /focus-areas/{id}`). Pure (no React), so it is unit-tested. The server
 * validates the same rules and its `400 VALIDATION_ERROR` details are shown on the fields when it disagrees.
 */
import type { FieldErrors } from './invite.ts'

export const FOCUS_AREA_LIMITS = {
  nameMin: 2,
  nameMax: 100,
  /** "Optional. Empty means none." */
  descriptionMax: 500,
} as const

/** `POST /focus-areas`. A new focus area is always active ("other fields are ignored"). */
export interface CreateFocusAreaBody {
  name: string
  description?: string
}

/** `PATCH /focus-areas/{id}`: at least one field; `description: null` clears it. */
export interface UpdateFocusAreaBody {
  name?: string
  description?: string | null
  active?: boolean
}

function checkName(raw: string, errors: FieldErrors): string {
  const name = raw.trim()
  if (name.length < FOCUS_AREA_LIMITS.nameMin) errors.name = `Enter a name (at least ${FOCUS_AREA_LIMITS.nameMin} characters).`
  else if (name.length > FOCUS_AREA_LIMITS.nameMax) errors.name = `Use at most ${FOCUS_AREA_LIMITS.nameMax} characters.`
  return name
}

function checkDescription(raw: string, errors: FieldErrors): string {
  const description = raw.trim()
  if (description.length > FOCUS_AREA_LIMITS.descriptionMax) errors.description = `Use at most ${FOCUS_AREA_LIMITS.descriptionMax} characters.`
  return description
}

export function validateNewFocusArea(form: { name: string; description: string }): { errors: FieldErrors; body: CreateFocusAreaBody | null } {
  const errors: FieldErrors = {}
  const name = checkName(form.name, errors)
  const description = checkDescription(form.description, errors)
  if (Object.keys(errors).length > 0) return { errors, body: null }
  return { errors, body: description === '' ? { name } : { name, description } }
}

/** Only the fields that differ from what the area has now. `unchanged` when there is nothing to send. */
export function validateFocusAreaEdit(
  current: { name: string; description: string | null },
  form: { name: string; description: string },
): { errors: FieldErrors; body: UpdateFocusAreaBody | null; unchanged: boolean } {
  const errors: FieldErrors = {}
  const name = checkName(form.name, errors)
  const description = checkDescription(form.description, errors)
  if (Object.keys(errors).length > 0) return { errors, body: null, unchanged: false }

  const body: UpdateFocusAreaBody = {}
  if (name !== current.name) body.name = name
  const nextDescription = description === '' ? null : description
  if (nextDescription !== (current.description || null)) body.description = nextDescription
  if (Object.keys(body).length === 0) return { errors, body: null, unchanged: true }
  return { errors, body, unchanged: false }
}

/** The filter of `GET /focus-areas`: `true` only active, `false` only retired, omitted for all. */
export const FOCUS_AREA_VIEWS = ['all', 'active', 'retired'] as const
export type FocusAreaView = (typeof FOCUS_AREA_VIEWS)[number]

export function activeFilterOf(view: FocusAreaView): boolean | undefined {
  return view === 'active' ? true : view === 'retired' ? false : undefined
}
