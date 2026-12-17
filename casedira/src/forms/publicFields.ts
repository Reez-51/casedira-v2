/**
 * The small checks the public forms (case submission, paralegal application, status checks) share.
 * Pure (no React), so it is unit-tested. Everything here only saves a round trip and explains the
 * rule in plain words: the SERVER validates the same limits and its `400 VALIDATION_ERROR` details
 * are shown on the fields when it disagrees.
 *
 * Errors are keyed by the API's own field path (`submitter.email`, `referees.0.full_name`), so the
 * server's `details` and ours land on the same fields.
 */
import { isCountryCode, isLanguageCode } from './publicCountries.ts'
import { looksLikeEmail, type FieldErrors } from './invite.ts'

export type { FieldErrors }

/** `YYYY-MM-DD` that is a real calendar date (not `2026-02-31`). */
export function isRealDate(value: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value)
  if (!match) return false
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])]
  const date = new Date(year, month - 1, day)
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day
}

/** A phone number with its country code (`+234 803 555 0142`): the shape only, the server checks it is real. */
export function looksLikePhone(value: string): boolean {
  const v = value.trim()
  if (!/^\+[\d\s().-]+$/.test(v)) return false
  const digits = v.replace(/\D/g, '')
  return digits.length >= 7 && digits.length <= 15
}

export interface TextRule {
  /** What to call it in a sentence: "your full name". */
  what: string
  min?: number
  max: number
  optional?: boolean
}

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)

/** Trims, checks the documented length, records the problem under `path`. Returns the trimmed text. */
export function checkText(errors: FieldErrors, path: string, raw: string, rule: TextRule): string {
  const value = raw.trim()
  if (value === '') {
    if (!rule.optional) errors[path] = `Enter ${rule.what}.`
    return ''
  }
  if (rule.min !== undefined && value.length < rule.min) {
    errors[path] = `${capital(rule.what)} must be at least ${rule.min} characters.`
  } else if (value.length > rule.max) {
    errors[path] = `Use at most ${rule.max} characters (you have ${value.length}).`
  }
  return value
}

export function checkEmail(errors: FieldErrors, path: string, raw: string, what = 'your email address'): string {
  const value = raw.trim()
  if (value === '') errors[path] = `Enter ${what}.`
  else if (value.length > 254) errors[path] = 'Use at most 254 characters.'
  else if (!looksLikeEmail(value)) errors[path] = 'That does not look like an email address. Check it for typing mistakes.'
  return value
}

export function checkPhone(errors: FieldErrors, path: string, raw: string, optional = false): string {
  const value = raw.trim()
  if (value === '') {
    if (!optional) errors[path] = 'Enter a phone number with its country code, for example +234 803 555 0142.'
  } else if (value.length > 32) errors[path] = 'Use at most 32 characters.'
  else if (!looksLikePhone(value)) errors[path] = 'Start with the country code, for example +234 803 555 0142.'
  return value
}

export function checkCountry(errors: FieldErrors, path: string, raw: string): string {
  const value = raw.trim().toUpperCase()
  if (value === '') errors[path] = 'Choose a country.'
  else if (!isCountryCode(value)) errors[path] = 'Choose a country from the list.'
  return value
}

export function checkLanguageCode(errors: FieldErrors, path: string, raw: string): string {
  const value = raw.trim().toLowerCase()
  if (!isLanguageCode(value)) errors[path] = 'Use a language code such as en, fr or yo.'
  return value
}

/** A whole number in a range, typed into a text box: `''` is "not given". Returns `null` when empty or wrong. */
export function checkWholeNumber(
  errors: FieldErrors,
  path: string,
  raw: string,
  rule: { what: string; min: number; max: number; optional?: boolean },
): number | null {
  const value = raw.trim()
  if (value === '') {
    if (!rule.optional) errors[path] = `Enter ${rule.what}.`
    return null
  }
  if (!/^\d{1,9}$/.test(value)) {
    errors[path] = `Enter ${rule.what} as a whole number.`
    return null
  }
  const n = Number(value)
  if (n < rule.min || n > rule.max) {
    errors[path] = `Enter ${rule.what} between ${rule.min.toLocaleString('en')} and ${rule.max.toLocaleString('en')}.`
    return null
  }
  return n
}

/** Choose one of a fixed list (a `<select>`): `''` means nothing chosen yet. */
export function checkChoice<T extends string>(
  errors: FieldErrors,
  path: string,
  raw: string,
  allowed: readonly T[],
  message: string,
): T | null {
  const found = allowed.find((option) => option === raw)
  if (!found) errors[path] = message
  return found ?? null
}

/** The server says `referees[0].email`; the form keys are `referees.0.email`. */
export function normalizeServerPath(field: string): string {
  return field.replace(/\[(\d+)\]/g, '.$1')
}

/**
 * The server's `details` as `{ path: message }`, split into the ones that belong to a field this
 * form has (`placed`) and the rest (`other`: a failed security check, a file rule...), which the page
 * shows in a banner so that no server sentence is lost.
 */
export function splitServerErrors(
  fields: Record<string, string>,
  known: readonly string[],
): { placed: FieldErrors; other: string[] } {
  const placed: FieldErrors = {}
  const other: string[] = []
  for (const [field, message] of Object.entries(fields)) {
    const path = normalizeServerPath(field)
    if (known.includes(path)) placed[path] = message
    else other.push(message)
  }
  return { placed, other }
}
