import type { HttpClient } from '../http/client.ts'
import { getFileLink } from '../http/download.ts'
import {
  asBool,
  asInt,
  asIntOrNull,
  asString,
  asStringOrNull,
  clampLimit,
  clampPage,
  invalidResponse,
  isRecord,
  asArray,
  parseFocusArea,
  parsePageInfo,
  parsePerson,
  searchTerm,
  type FocusAreaRef,
  type PageInfo,
  type PersonRef,
} from './inboxParsing.ts'

/**
 * The staff inbox of case submissions, and nothing else. No React in here, and it takes the HTTP client
 * as an argument, so the unit tests drive it with a fake server.
 *
 *   GET   /submissions                         the inbox (view_case_submissions | manage_case_submissions)
 *   GET   /submissions/{id}                    one submission in full, files and history
 *   PATCH /submissions/{id}                    triage: stage, conflict check, notes, message (manage_case_submissions)
 *   GET   /submissions/{id}/files/{fileId}/link  a download link that works for 5 minutes
 *   POST  /submissions/{id}/convert            turn an accepted submission into a case (manage_case_submissions + create_cases)
 *
 * Enum fields stay `string` on purpose: a stage the document does not list yet must still show.
 */

/* ---- the documented enums (the option lists of the screens are built from these) ------------------ */

export const SUBMISSION_STATUSES = ['new', 'in_review', 'accepted', 'declined', 'converted'] as const
/** `status` of `PATCH /submissions/{id}`: `new` and `converted` are never set by hand. */
export const SUBMISSION_TARGET_STATUSES = ['in_review', 'accepted', 'declined'] as const
export const CONFLICT_CHECKS = ['pending', 'clear', 'conflict_found'] as const
export const SUBMISSION_SORTS = ['newest', 'oldest', 'priority'] as const

export type SubmissionStatus = (typeof SUBMISSION_STATUSES)[number]
export type SubmissionTargetStatus = (typeof SUBMISSION_TARGET_STATUSES)[number]
export type ConflictCheck = (typeof CONFLICT_CHECKS)[number]
export type SubmissionSort = (typeof SUBMISSION_SORTS)[number]

/* ---- what the endpoints return ------------------------------------------------------------------ */

/** One row of the inbox (`GET /submissions`). */
export interface SubmissionSummary {
  id: string
  reference: string
  status: string
  submitter_type: string
  submitter_name: string
  organization_name: string | null
  title: string
  /** `null` = the person was "not sure": staff decide. */
  focus_area: FocusAreaRef | null
  is_urgent: boolean
  safety_concern: boolean
  /** `YYYY-MM-DD`. */
  deadline_date: string | null
  conflict_check: string
  created_at: string
  updated_at: string
  reviewed_at: string | null
}

export interface SubmissionFile {
  id: string
  kind: string
  original_name: string
  mime_type: string
  size_bytes: number
  /** Voice notes only. */
  duration_seconds: number | null
  created_at: string
}

export interface SubmissionEvent {
  id: number
  created_at: string
  /** `submitted`, `status_changed` or `conflict_check_changed`. */
  event: string
  from_value: string | null
  to_value: string | null
  /** The internal reason (a decline). */
  reason: string | null
  /** `null` = nobody (the form itself). */
  actor: PersonRef | null
}

/** One submission in full (`GET /submissions/{id}`, and the answer to a PATCH). */
export interface Submission extends SubmissionSummary {
  relationship_to_matter: string
  submitter_email: string
  submitter_phone: string
  preferred_contact_method: string
  preferred_language: string
  /** `false`: do not leave a message (other people may see the phone). */
  safe_to_leave_message: boolean
  submitter_country: string
  submitter_state: string
  submitter_city: string | null
  description: string
  incident_date: string | null
  incident_ongoing: boolean
  incident_country: string
  incident_state: string
  incident_city: string | null
  other_parties: string | null
  urgency_reason: string | null
  /** Sensitive. */
  safety_details: string | null
  already_in_court: boolean
  prior_actions: string | null
  people_affected: number | null
  desired_outcome: string | null
  consent_version: string
  consent_privacy_at: string
  acknowledged_no_attorney_client: boolean
  consent_to_contact: boolean
  reviewed_by: PersonRef | null
  /** The case it became. `null` when not converted, or when the reader may not see that case. */
  case: { id: string; reference: string } | null
  /** Internal. */
  review_notes: string | null
  /** Internal. */
  decline_reason: string | null
  /** What the submitter sees when they check on their submission. */
  public_message: string | null
  files: SubmissionFile[]
  /** The history, oldest first. */
  events: SubmissionEvent[]
}

export interface SubmissionPage {
  submissions: SubmissionSummary[]
  pagination: PageInfo
}

/** The filters of `GET /submissions`. Unset keys are not sent. */
export interface SubmissionListQuery {
  page?: number
  limit?: number
  status?: string
  conflict_check?: string
  urgent?: boolean
  safety?: boolean
  focus_area_id?: string
  /** `true`: only the ones with no focus area ("not sure"). */
  unassigned?: boolean
  /** Sent only when it has at least 2 characters (the server refuses shorter). */
  q?: string
  sort?: string
}

/** The body of `PATCH /submissions/{id}`: send only what changed (at least one). */
export interface SubmissionUpdate {
  status?: SubmissionTargetStatus
  conflict_check?: ConflictCheck
  review_notes?: string | null
  /** Required (2-2000 characters) when `status` is `declined`. */
  decline_reason?: string | null
  public_message?: string | null
}

/** The body of `POST /submissions/{id}/convert`. */
export interface ConvertBody {
  /** Needed only when the submission has no focus area. */
  focus_area_id?: string
}

/** The case a conversion made: only what the screen needs (the answer is the whole new case). */
export interface ConvertedCase {
  id: string
  reference: string
  status: string
  title: string
  client_name: string
  focus_area: FocusAreaRef | null
}

export interface SubmissionFileLink {
  /** A signed link, good for ~5 minutes: open it at once, never keep it. */
  url: string
  expires_in_seconds: number
}

/* ---- reading the answers ------------------------------------------------------------------------- */

export function parseSubmissionSummary(raw: unknown): SubmissionSummary | null {
  if (!isRecord(raw) || typeof raw.id !== 'string' || typeof raw.reference !== 'string') return null
  return {
    id: raw.id,
    reference: raw.reference,
    status: asString(raw.status),
    submitter_type: asString(raw.submitter_type),
    submitter_name: asString(raw.submitter_name),
    organization_name: asStringOrNull(raw.organization_name),
    title: asString(raw.title),
    focus_area: parseFocusArea(raw.focus_area),
    is_urgent: asBool(raw.is_urgent),
    safety_concern: asBool(raw.safety_concern),
    deadline_date: asStringOrNull(raw.deadline_date),
    conflict_check: asString(raw.conflict_check),
    created_at: asString(raw.created_at),
    updated_at: asString(raw.updated_at),
    reviewed_at: asStringOrNull(raw.reviewed_at),
  }
}

function parseFile(raw: unknown): SubmissionFile | null {
  if (!isRecord(raw) || typeof raw.id !== 'string') return null
  return {
    id: raw.id,
    kind: asString(raw.kind),
    original_name: asString(raw.original_name),
    mime_type: asString(raw.mime_type),
    size_bytes: asInt(raw.size_bytes),
    duration_seconds: asIntOrNull(raw.duration_seconds),
    created_at: asString(raw.created_at),
  }
}

function parseEvent(raw: unknown, index: number): SubmissionEvent | null {
  if (!isRecord(raw)) return null
  return {
    id: asInt(raw.id, index),
    created_at: asString(raw.created_at),
    event: asString(raw.event),
    from_value: asStringOrNull(raw.from_value),
    to_value: asStringOrNull(raw.to_value),
    reason: asStringOrNull(raw.reason),
    actor: parsePerson(raw.actor),
  }
}

export function parseSubmission(raw: unknown): Submission | null {
  const summary = parseSubmissionSummary(raw)
  if (!summary || !isRecord(raw)) return null
  const linkedCase = isRecord(raw.case) && typeof raw.case.id === 'string' ? { id: raw.case.id, reference: asString(raw.case.reference) } : null
  return {
    ...summary,
    relationship_to_matter: asString(raw.relationship_to_matter),
    submitter_email: asString(raw.submitter_email),
    submitter_phone: asString(raw.submitter_phone),
    preferred_contact_method: asString(raw.preferred_contact_method),
    preferred_language: asString(raw.preferred_language),
    // Unknown is read as "not safe": a message is never left on a guess.
    safe_to_leave_message: asBool(raw.safe_to_leave_message, false),
    submitter_country: asString(raw.submitter_country),
    submitter_state: asString(raw.submitter_state),
    submitter_city: asStringOrNull(raw.submitter_city),
    description: asString(raw.description),
    incident_date: asStringOrNull(raw.incident_date),
    incident_ongoing: asBool(raw.incident_ongoing),
    incident_country: asString(raw.incident_country),
    incident_state: asString(raw.incident_state),
    incident_city: asStringOrNull(raw.incident_city),
    other_parties: asStringOrNull(raw.other_parties),
    urgency_reason: asStringOrNull(raw.urgency_reason),
    safety_details: asStringOrNull(raw.safety_details),
    already_in_court: asBool(raw.already_in_court),
    prior_actions: asStringOrNull(raw.prior_actions),
    people_affected: asIntOrNull(raw.people_affected),
    desired_outcome: asStringOrNull(raw.desired_outcome),
    consent_version: asString(raw.consent_version),
    consent_privacy_at: asString(raw.consent_privacy_at),
    acknowledged_no_attorney_client: asBool(raw.acknowledged_no_attorney_client),
    consent_to_contact: asBool(raw.consent_to_contact),
    reviewed_by: parsePerson(raw.reviewed_by),
    case: linkedCase,
    review_notes: asStringOrNull(raw.review_notes),
    decline_reason: asStringOrNull(raw.decline_reason),
    public_message: asStringOrNull(raw.public_message),
    files: asArray(raw.files).flatMap((f) => parseFile(f) ?? []),
    events: asArray(raw.events).flatMap((e, i) => parseEvent(e, i) ?? []),
  }
}

function parseConvertedCase(raw: unknown): ConvertedCase | null {
  if (!isRecord(raw) || typeof raw.id !== 'string') return null
  return {
    id: raw.id,
    reference: asString(raw.reference),
    status: asString(raw.status),
    title: asString(raw.title),
    client_name: asString(raw.client_name),
    focus_area: parseFocusArea(raw.focus_area),
  }
}

/* ---- the service ---------------------------------------------------------------------------------- */

const submissionPath = (id: string) => `/submissions/${encodeURIComponent(id)}`

/** The query as the server wants it: bounded, and without a search that is too short. */
export function submissionQuery(query: SubmissionListQuery) {
  return {
    page: clampPage(query.page),
    limit: clampLimit(query.limit),
    status: query.status,
    conflict_check: query.conflict_check,
    urgent: query.urgent,
    safety: query.safety,
    focus_area_id: query.focus_area_id,
    unassigned: query.unassigned,
    q: searchTerm(query.q),
    sort: query.sort,
  }
}

export function createSubmissionsApi(client: HttpClient) {
  return {
    /** One page of the inbox. The page is exactly what the server cut: nothing is re-sorted or re-filtered. */
    async list(query: SubmissionListQuery = {}, signal?: AbortSignal): Promise<SubmissionPage> {
      const sent = submissionQuery(query)
      const data = await client.get<{ submissions?: unknown; pagination?: unknown }>('/submissions', { query: sent, signal })
      const submissions = asArray(data?.submissions).flatMap((row) => parseSubmissionSummary(row) ?? [])
      return { submissions, pagination: parsePageInfo(data?.pagination, submissions.length, { page: sent.page, limit: sent.limit }) }
    },

    async get(id: string, signal?: AbortSignal): Promise<Submission> {
      const data = await client.get<{ submission?: unknown }>(submissionPath(id), { signal })
      const submission = parseSubmission(data?.submission)
      if (!submission) throw invalidResponse()
      return submission
    },

    /** Triage. Send only the fields that changed. Answers with the whole submission again. */
    async update(id: string, body: SubmissionUpdate, signal?: AbortSignal): Promise<Submission> {
      const data = await client.patch<{ submission?: unknown }>(submissionPath(id), body, { signal })
      const submission = parseSubmission(data?.submission)
      if (!submission) throw invalidResponse()
      return submission
    },

    /**
     * A link to download one file: valid ~5 minutes, signed for that file. Ask again when it expires, and
     * hand it straight to `openFileLink`; never store it.
     */
    async fileLink(id: string, fileId: string, signal?: AbortSignal): Promise<SubmissionFileLink> {
      const link = await getFileLink(client, `${submissionPath(id)}/files/${encodeURIComponent(fileId)}/link`, signal)
      return { url: link.url, expires_in_seconds: asInt(link.expires_in_seconds) }
    },

    /**
     * Turn an ACCEPTED submission into a case (once). `idempotencyKey` is required: hold one per attempt
     * (createIdempotencyKeeper) so a double click or a retry after a lost answer makes ONE case.
     */
    async convert(id: string, body: ConvertBody, idempotencyKey: string, signal?: AbortSignal): Promise<ConvertedCase> {
      const data = await client.post<{ case?: unknown }>(`${submissionPath(id)}/convert`, body, { idempotencyKey, signal })
      const created = parseConvertedCase(data?.case)
      if (!created) throw invalidResponse()
      return created
    },
  }
}

export type SubmissionsApi = ReturnType<typeof createSubmissionsApi>
