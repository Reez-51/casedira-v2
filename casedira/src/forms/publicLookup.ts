/**
 * The "check on my case / application" forms: a reference and an access code, as the backend's
 * OpenAPI document describes them (`POST /public/submissions/status`, `/public/applications/status`,
 * `/public/applications/withdraw`). Pure (no React), so it is unit-tested.
 *
 * "The reference and code are accepted in any letter case; the code with or without dashes and
 * spaces", so the form does not rewrite them: it only refuses what can never match.
 */
import type { FieldErrors } from './publicFields.ts'

export type LookupKind = 'submission' | 'application'

export interface LookupForm {
  reference: string
  accessCode: string
}

/** An access code is "16 letters and numbers"; dashes and spaces are only for reading. */
export const ACCESS_CODE_LENGTH = 16
/** `maxLength` of the documented `access_code` field. */
export const ACCESS_CODE_MAX_INPUT = 40

/** The access code with its dashes and spaces taken out (for counting, never for sending). */
export const accessCodeCharacters = (raw: string) => raw.replace(/[\s-]/g, '')

export const LOOKUP_EXAMPLE = {
  submission: { reference: 'CD-2026-7K3F9Q', accessCode: 'K7M2-9QXA-R4TP-W8NB' },
  application: { reference: 'PA-2026-7K3F9Q', accessCode: 'K7M2-9QXA-R4TP-W8NB' },
} as const

export function validateLookup(form: LookupForm, kind: LookupKind): FieldErrors {
  const errors: FieldErrors = {}
  const reference = form.reference.trim()
  if (reference === '') errors.reference = 'Enter the reference you were given.'
  else if (kind === 'application' && !/^PA-/i.test(reference)) {
    errors.reference = `An application reference starts with PA-, for example ${LOOKUP_EXAMPLE.application.reference}.`
  }

  const code = accessCodeCharacters(form.accessCode)
  if (code === '') errors.access_code = 'Enter the access code you were given.'
  else if (form.accessCode.length > ACCESS_CODE_MAX_INPUT || !/^[A-Za-z0-9]+$/.test(code) || code.length !== ACCESS_CODE_LENGTH) {
    errors.access_code = `An access code is ${ACCESS_CODE_LENGTH} letters and numbers, for example ${LOOKUP_EXAMPLE[kind].accessCode}.`
  }
  return errors
}

/** The body of the status and withdraw calls. Trimmed only: the server ignores case, dashes and spaces. */
export function lookupBody(form: LookupForm): { reference: string; access_code: string } {
  return { reference: form.reference.trim(), access_code: form.accessCode.trim() }
}
