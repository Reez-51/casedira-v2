import { looksLikeEmail } from './invite.ts'
import type { Checked, FieldErrors } from './caseFormErrors.ts'

/*
 * The other people in a matter (`POST` / `PATCH /cases/{id}/parties`). The limits are the OpenAPI
 * document's; the server checks them again and its `400 VALIDATION_ERROR` details are shown on the
 * fields when it disagrees. Pure, so it is unit-tested.
 */

export const PARTY_ROLES = ['opposing_party', 'witness', 'counsel', 'other'] as const
export type PartyRole = (typeof PARTY_ROLES)[number]

export const PARTY_ROLE_LABELS: Record<PartyRole, string> = {
  opposing_party: 'Opposing party',
  witness: 'Witness',
  counsel: 'Counsel',
  other: 'Other',
}

export const PARTY_LIMITS = {
  nameMin: 2,
  nameMax: 255,
  organizationMin: 2,
  organizationMax: 255,
  emailMax: 254,
  notesMax: 2000,
  /** E.164 has at most 15 digits. */
  phoneDigitsMin: 7,
  phoneDigitsMax: 15,
} as const

/** What the form holds: every field is text, as typed. */
export interface PartyForm {
  role: PartyRole
  name: string
  organization: string
  email: string
  phone: string
  notes: string
}

export const EMPTY_PARTY_FORM: PartyForm = { role: 'opposing_party', name: '', organization: '', email: '', phone: '', notes: '' }

/** `POST` body: `role` and `name` are required, the rest is left out when empty. */
export interface PartyBody {
  role: PartyRole
  name: string
  organization?: string
  email?: string
  phone?: string
  notes?: string
}

/** `PATCH` body: only what changed; `null` clears an optional field ("null or an empty string clears it"). */
export interface PartyPatch {
  role?: PartyRole
  name?: string
  organization?: string | null
  email?: string | null
  phone?: string | null
  notes?: string | null
}

/** What a party must have for the form to start from it. */
export interface PartyLike {
  role: PartyRole
  name: string
  organization: string | null
  email: string | null
  phone: string | null
  notes: string | null
}

export const formFromParty = (party: PartyLike): PartyForm => ({
  role: party.role,
  name: party.name,
  organization: party.organization ?? '',
  email: party.email ?? '',
  phone: party.phone ?? '',
  notes: party.notes ?? '',
})

/** "With the country code": a leading + and 7 to 15 digits (spaces, dashes and brackets are fine). */
export function looksLikePhone(value: string): boolean {
  if (!/^\+[\d\s().-]+$/.test(value)) return false
  const digits = value.replace(/\D/g, '').length
  return digits >= PARTY_LIMITS.phoneDigitsMin && digits <= PARTY_LIMITS.phoneDigitsMax
}

const checkName = (value: string): string | undefined =>
  value.length < PARTY_LIMITS.nameMin
    ? `Enter their name (at least ${PARTY_LIMITS.nameMin} characters).`
    : value.length > PARTY_LIMITS.nameMax
      ? `Use at most ${PARTY_LIMITS.nameMax} characters.`
      : undefined

const checkOrganization = (value: string): string | undefined =>
  value.length < PARTY_LIMITS.organizationMin
    ? `Use at least ${PARTY_LIMITS.organizationMin} characters, or leave it empty.`
    : value.length > PARTY_LIMITS.organizationMax
      ? `Use at most ${PARTY_LIMITS.organizationMax} characters.`
      : undefined

const checkEmail = (value: string): string | undefined =>
  value.length > PARTY_LIMITS.emailMax
    ? `Use at most ${PARTY_LIMITS.emailMax} characters.`
    : !looksLikeEmail(value)
      ? 'Enter a valid email address, like name@organisation.org.'
      : undefined

const checkPhone = (value: string): string | undefined =>
  looksLikePhone(value) ? undefined : 'Enter the number with the country code, like +234 803 555 0199.'

const checkNotes = (value: string): string | undefined =>
  value.length > PARTY_LIMITS.notesMax ? `Use at most ${PARTY_LIMITS.notesMax} characters.` : undefined

const isRole = (value: string): value is PartyRole => (PARTY_ROLES as readonly string[]).includes(value)

/** A new party. */
export function validateNewParty(form: PartyForm): Checked<PartyBody> {
  const errors: FieldErrors = {}
  const name = form.name.trim()
  const organization = form.organization.trim()
  const email = form.email.trim()
  const phone = form.phone.trim()
  const notes = form.notes.trim()

  if (!isRole(form.role)) errors.role = 'Choose how they are involved.'
  const nameError = checkName(name)
  if (nameError) errors.name = nameError
  if (organization) {
    const message = checkOrganization(organization)
    if (message) errors.organization = message
  }
  if (email) {
    const message = checkEmail(email)
    if (message) errors.email = message
  }
  if (phone) {
    const message = checkPhone(phone)
    if (message) errors.phone = message
  }
  const notesError = checkNotes(notes)
  if (notesError) errors.notes = notesError

  if (Object.keys(errors).length > 0) return { errors, body: null }
  const body: PartyBody = { role: form.role, name }
  if (organization) body.organization = organization
  if (email) body.email = email
  if (phone) body.phone = phone
  if (notes) body.notes = notes
  return { errors, body }
}

/**
 * An edit: ONLY the fields that changed are sent, so someone else's change to another field is not
 * overwritten. An optional field that was emptied is sent as `null`. Only a changed field is checked,
 * so an old value that would not pass today does not block saving something else.
 * `body` is `{}` when nothing changed (use `isEmptyPatch`).
 */
export function validatePartyEdit(original: PartyLike, form: PartyForm): Checked<PartyPatch> {
  const errors: FieldErrors = {}
  const patch: PartyPatch = {}

  if (!isRole(form.role)) errors.role = 'Choose how they are involved.'
  else if (form.role !== original.role) patch.role = form.role

  const name = form.name.trim()
  if (name !== original.name) {
    const message = checkName(name)
    if (message) errors.name = message
    else patch.name = name
  }

  const organization = form.organization.trim()
  if (organization !== (original.organization ?? '')) {
    const message = organization ? checkOrganization(organization) : undefined
    if (message) errors.organization = message
    else patch.organization = organization || null
  }

  // The server stores an email in lower case, so a change of capitals alone is not a change.
  const email = form.email.trim()
  if (email.toLowerCase() !== (original.email ?? '').toLowerCase()) {
    const message = email ? checkEmail(email) : undefined
    if (message) errors.email = message
    else patch.email = email || null
  }

  const phone = form.phone.trim()
  if (phone !== (original.phone ?? '')) {
    const message = phone ? checkPhone(phone) : undefined
    if (message) errors.phone = message
    else patch.phone = phone || null
  }

  const notes = form.notes.trim()
  if (notes !== (original.notes ?? '')) {
    const message = checkNotes(notes)
    if (message) errors.notes = message
    else patch.notes = notes || null
  }

  return Object.keys(errors).length > 0 ? { errors, body: null } : { errors, body: patch }
}

export const isEmptyPatch = (patch: object): boolean => Object.keys(patch).length === 0
