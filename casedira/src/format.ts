/**
 * Showing API values to people. Pure (no React), so the unit tests run it as is.
 *
 * Dates in this API come in two shapes: a calendar date `YYYY-MM-DD` (a deadline, "the firm's
 * local calendar date") and a timestamp (`created_at`). A calendar date must NOT go through
 * `new Date('2026-12-16')`, which reads it as UTC midnight and can show the previous day in a
 * timezone west of Greenwich: it is built from its parts instead.
 */

const NOT_AVAILABLE = '—'

const CALENDAR_DATE = /^(\d{4})-(\d{2})-(\d{2})$/

/** `2026-12-16` (or a timestamp) -> "16 Dec 2026". Empty or unreadable -> "—". */
export function formatDate(value: string | null | undefined, locale?: string): string {
  if (!value) return NOT_AVAILABLE
  const parts = CALENDAR_DATE.exec(value)
  const date = parts ? new Date(Number(parts[1]), Number(parts[2]) - 1, Number(parts[3])) : new Date(value)
  if (Number.isNaN(date.getTime())) return NOT_AVAILABLE
  return date.toLocaleDateString(locale, { day: 'numeric', month: 'short', year: 'numeric' })
}

/** A timestamp -> "16 Dec 2026, 14:05". Empty or unreadable -> "—". */
export function formatDateTime(value: string | null | undefined, locale?: string): string {
  if (!value) return NOT_AVAILABLE
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return NOT_AVAILABLE
  return date.toLocaleString(locale, { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })
}

/** A task's `due_time` (`HH:MM` or `HH:MM:SS`) -> `HH:MM`. */
export function formatTime(value: string | null | undefined): string {
  if (!value) return ''
  const match = /^(\d{2}):(\d{2})/.exec(value)
  return match ? `${match[1]}:${match[2]}` : ''
}

/** `filing_deadline` -> "Filing deadline". */
export function titleCase(value: string | null | undefined): string {
  if (!value) return NOT_AVAILABLE
  const words = value.replaceAll('_', ' ').trim()
  return words.charAt(0).toUpperCase() + words.slice(1)
}

/** Today as the firm's calendar date `YYYY-MM-DD`, in THIS browser's timezone (the API never decides what "today" is). */
export function todayIso(now: Date = new Date()): string {
  return isoDate(now)
}

/** `YYYY-MM-DD` of a date in local time. */
export function isoDate(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${date.getFullYear()}-${month}-${day}`
}

/** The calendar date `days` days before/after `from` (negative = before). */
export function addDaysIso(days: number, from: Date = new Date()): string {
  const d = new Date(from.getFullYear(), from.getMonth(), from.getDate() + days)
  return isoDate(d)
}

/** A person from the API: their name, or a stand-in when it is null. */
export function personName(person: { full_name?: string | null; id?: string } | null | undefined, fallback = 'Not assigned'): string {
  if (!person) return fallback
  return person.full_name || person.id || 'A colleague'
}

/** Titles that come before the first name. "Dr. Ada Obi" is greeted as "Ada", not "Dr.". */
const HONORIFICS = new Set(['mr', 'mrs', 'ms', 'miss', 'mx', 'dr', 'prof', 'professor', 'rev', 'hon', 'sir', 'chief', 'barr', 'engr', 'alhaji', 'alhaja'])

/**
 * The main (first) name of a person, for a greeting: "ThankGod Sunday" -> "ThankGod". A leading title is
 * skipped when a name follows it. With no usable name it returns `fallback`. The full name is not changed
 * anywhere else; this is only for addressing the person.
 */
export function firstName(fullName: string | null | undefined, fallback = ''): string {
  const parts = (fullName ?? '').trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return fallback
  const isTitle = (word: string) => HONORIFICS.has(word.replace(/\.+$/, '').toLowerCase())
  const first = parts.length > 1 && isTitle(parts[0]) ? parts[1] : parts[0]
  return first
}
