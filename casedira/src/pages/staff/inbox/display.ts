import { titleCase } from '../../../format.ts'
import type { ApplicationEvent } from '../../../services/applications.ts'
import type { PersonRef } from '../../../services/inboxParsing.ts'
import type { SubmissionEvent } from '../../../services/submissions.ts'

/*
 * How the review desks word and colour API values for people. Pure (no React), so the unit tests run it
 * as is. A value the document does not list is shown with `titleCase`, never hidden.
 */

type Labels = Readonly<Record<string, string>>

/** The label of a documented value, or a readable version of an unknown one. */
export const labelOf = (labels: Labels, value: string | null | undefined): string =>
  value && Object.hasOwn(labels, value) ? labels[value] : titleCase(value)

export const SUBMISSION_STATUS_LABELS: Labels = {
  new: 'New',
  in_review: 'In review',
  accepted: 'Accepted',
  declined: 'Declined',
  converted: 'Converted to a case',
}

export const CONFLICT_CHECK_LABELS: Labels = {
  pending: 'Pending',
  clear: 'Clear',
  conflict_found: 'Conflict found',
}

export const SORT_LABELS: Labels = {
  newest: 'Newest first',
  oldest: 'Oldest first',
  priority: 'Priority: safety, then urgent, oldest first',
}

export const SUBMITTER_TYPE_LABELS: Labels = {
  individual: 'An individual, for themselves',
  on_behalf_of_someone: 'On behalf of someone else',
  community_or_group: 'A community or group',
  organization: 'An organisation',
}

export const RELATIONSHIP_LABELS: Labels = {
  self: 'Themselves',
  family_member: 'A family member',
  friend: 'A friend',
  witness: 'A witness',
  community_representative: 'A community representative',
  organization_representative: 'An organisation representative',
  other: 'Other',
}

export const CONTACT_METHOD_LABELS: Labels = {
  email: 'Email',
  phone_call: 'Phone call',
  sms: 'SMS',
  whatsapp: 'WhatsApp',
}

export const APPLICATION_STATUS_LABELS: Labels = {
  pending: 'Received',
  processing: 'Being reviewed',
  accepted: 'Accepted',
  rejected: 'Rejected',
  withdrawn: 'Withdrawn',
}

export const QUALIFICATION_LABELS: Labels = {
  qualified_lawyer: 'Qualified lawyer',
  law_graduate: 'Law graduate',
  law_student: 'Law student',
  paralegal_certificate: 'Paralegal certificate',
  none: 'No legal qualification',
}

export const AVAILABILITY_LABELS: Labels = {
  full_time: 'Full-time',
  part_time: 'Part-time',
  volunteer: 'Volunteer',
  flexible: 'Flexible',
}

export const EDUCATION_LABELS: Labels = {
  secondary: 'Secondary school',
  diploma: 'Diploma',
  bachelors: "Bachelor's degree",
  masters: "Master's degree",
  doctorate: 'Doctorate',
  other: 'Other',
}

export const FILE_KIND_LABELS: Labels = {
  document: 'Document',
  image: 'Image',
  audio: 'Voice note',
  cv: 'CV',
  certificate: 'Certificate',
  other: 'Other file',
}

/* ---- tones (the Pill's colours; the words always say the same thing, so colour is never the only signal) */

export type PillTone = '' | 'ok' | 'w' | 'b'

export function submissionStatusTone(status: string): PillTone {
  if (status === 'new') return 'w'
  if (status === 'accepted' || status === 'converted') return 'ok'
  return ''
}

export function conflictTone(check: string): PillTone {
  if (check === 'clear') return 'ok'
  if (check === 'conflict_found') return 'b'
  return 'w'
}

export function applicationStatusTone(status: string): PillTone {
  if (status === 'pending') return 'w'
  if (status === 'accepted') return 'ok'
  return ''
}

/* ---- people, places, sizes ------------------------------------------------------------------------ */

/** Who did it. `nobody` says what a `null` person means in this history. */
export function whoText(person: PersonRef | null, nobody: string): string {
  if (!person) return nobody
  // The names of staff need `view_staff`; without it the API only says that someone acted.
  return person.full_name || 'A staff member'
}

/** "Nigeria (NG)" for an ISO 3166-1 alpha-2 code; the code itself when the browser cannot name it. */
export function countryName(code: string | null | undefined): string {
  if (!code) return ''
  try {
    const name = new Intl.DisplayNames(['en'], { type: 'region' }).of(code.toUpperCase())
    return name && name !== code.toUpperCase() ? `${name} (${code.toUpperCase()})` : code.toUpperCase()
  } catch {
    return code
  }
}

/** "English (en)" for a language code; the code itself when the browser cannot name it. */
export function languageName(code: string | null | undefined): string {
  if (!code) return ''
  try {
    const name = new Intl.DisplayNames(['en'], { type: 'language' }).of(code)
    return name && name.toLowerCase() !== code.toLowerCase() ? `${name} (${code})` : code
  } catch {
    return code
  }
}

export const yesNo = (value: boolean) => (value ? 'Yes' : 'No')

/** A comma-joined place: the parts that are filled in. */
export const placeText = (...parts: Array<string | null | undefined>) => parts.filter((p) => p && p.trim()).join(', ')

/** A voice note's length: 75 -> "1:15", 3725 -> "1:02:05". */
export function formatDuration(seconds: number | null | undefined): string {
  if (seconds === null || seconds === undefined || !Number.isFinite(seconds) || seconds < 0) return ''
  const total = Math.round(seconds)
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const s = total % 60
  const two = (n: number) => String(n).padStart(2, '0')
  return h > 0 ? `${h}:${two(m)}:${two(s)}` : `${m}:${two(s)}`
}

/* ---- the way back to the list --------------------------------------------------------------------- */

/**
 * Where "Back to the list" goes. The list passes its own address (path and filters) in the link's
 * router state; a detail page opened from an emailed link or a bookmark has none, and goes to the plain
 * list. Router state survives a refresh but is still only trusted when it is exactly this list's own
 * address: `/submissions` or `/submissions?...`, so it can never send the person somewhere else.
 */
export function backToList(state: unknown, listPath: string): string {
  const from = typeof state === 'object' && state !== null ? (state as { from?: unknown }).from : undefined
  if (typeof from !== 'string') return listPath
  const own = from === listPath || (from.startsWith(`${listPath}?`) && !/[\s#\\]/.test(from))
  return own ? from : listPath
}

/* ---- the history ----------------------------------------------------------------------------------- */

export interface HistoryEntry {
  id: number
  /** The raw timestamp; the screen formats it. */
  at: string
  /** What happened, in a sentence. */
  title: string
  /** The internal reason that was given, if any. */
  reason: string | null
  /** Who did it. */
  by: string
}

const change = (what: string, labels: Labels, from: string | null, to: string | null) =>
  from && to ? `${what} changed from ${labelOf(labels, from).toLowerCase()} to ${labelOf(labels, to).toLowerCase()}` : to ? `${what} set to ${labelOf(labels, to).toLowerCase()}` : `${what} changed`

/** One line of a submission's history. A `null` actor is the public form itself. */
export function submissionHistory(events: readonly SubmissionEvent[]): HistoryEntry[] {
  return events.map((e) => {
    const title =
      e.event === 'submitted'
        ? 'Submitted through the public form'
        : e.event === 'status_changed'
          ? change('Stage', SUBMISSION_STATUS_LABELS, e.from_value, e.to_value)
          : e.event === 'conflict_check_changed'
            ? change('Conflict check', CONFLICT_CHECK_LABELS, e.from_value, e.to_value)
            : `${titleCase(e.event)}${e.to_value ? `: ${titleCase(e.to_value)}` : ''}`
    return { id: e.id, at: e.created_at, title, reason: e.reason, by: whoText(e.actor, e.event === 'submitted' ? 'the person who submitted it' : 'the system') }
  })
}

/** One line of an application's history. A `null` actor is the applicant or the server. */
export function applicationHistory(events: readonly ApplicationEvent[]): HistoryEntry[] {
  return events.map((e) => {
    const title =
      e.event === 'submitted'
        ? 'Application received'
        : e.event === 'status_changed'
          ? change('Stage', APPLICATION_STATUS_LABELS, e.from_status, e.to_status)
          : e.event === 'invited'
            ? 'Invited to become a paralegal'
            : `${titleCase(e.event)}${e.to_status ? `: ${titleCase(e.to_status)}` : ''}`
    return { id: e.id, at: e.created_at, title, reason: e.reason, by: whoText(e.actor, e.event === 'submitted' ? 'the applicant' : 'the applicant or the system') }
  })
}
