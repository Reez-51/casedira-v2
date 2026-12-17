import type { HttpClient } from '../http/client.ts'
import { getFileLink } from '../http/download.ts'
import {
  asArray,
  asBool,
  asInt,
  asString,
  asStringArray,
  asStringOrNull,
  clampLimit,
  clampPage,
  invalidResponse,
  isRecord,
  parseFocusAreas,
  parsePageInfo,
  parsePerson,
  searchTerm,
  type FocusAreaRef,
  type PageInfo,
  type PersonRef,
} from './inboxParsing.ts'

/**
 * Paralegal applications, as the staff see them, and nothing else. No React in here, and it takes the
 * HTTP client as an argument, so the unit tests drive it with a fake server.
 *
 *   GET   /applications                          list (view_paralegal_applications | manage_paralegal_applications)
 *   GET   /applications/{id}                     one application in full: referees, files, history
 *   PATCH /applications/{id}                     stage and notes (manage_paralegal_applications)
 *   GET   /applications/{id}/files/{fileId}/link a download link that works for 5 minutes
 *   POST  /applications/{id}/invite              invite an accepted applicant to become a paralegal
 *                                                (manage_paralegal_applications + onboard_paralegals)
 *
 * Enum fields stay `string` on purpose: a stage the document does not list yet must still show.
 */

/* ---- the documented enums ----------------------------------------------------------------------- */

export const APPLICATION_STATUSES = ['pending', 'processing', 'accepted', 'rejected', 'withdrawn'] as const
export type ApplicationStatus = (typeof APPLICATION_STATUSES)[number]

/* ---- what the endpoints return ------------------------------------------------------------------ */

/** One row of the list (`GET /applications`). */
export interface ApplicationSummary {
  id: string
  reference: string
  status: string
  full_name: string
  email: string
  /** E.164. */
  phone: string
  /** ISO 3166-1 alpha-2. */
  country: string
  state: string
  legal_qualification: string
  years_of_experience: number
  availability: string
  created_at: string
  updated_at: string
  reviewed_at: string | null
  /** The paralegal account made from this application, once invited. */
  invited_profile_id: string | null
  focus_areas: FocusAreaRef[]
}

export interface Referee {
  /** 1 or 2. */
  position: number
  full_name: string
  email: string
  phone: string | null
  relationship: string
  organization: string | null
}

export interface ApplicationFile {
  id: string
  /** `cv`, `certificate` or `other`. */
  kind: string
  original_name: string
  mime_type: string
  size_bytes: number
  created_at: string
}

export interface ApplicationEvent {
  id: number
  created_at: string
  /** `submitted`, `status_changed` or `invited`. */
  event: string
  from_status: string | null
  to_status: string | null
  /** The internal reason for this change, if any. */
  reason: string | null
  /** `null` = nobody (the applicant or the server). */
  actor: PersonRef | null
  /** `invited`: the account that was created. */
  profile_id: string | null
}

/** One application in full (`GET /applications/{id}`, and the answer to a PATCH). */
export interface Application extends ApplicationSummary {
  city: string | null
  languages: string[]
  education_level: string
  education_field: string | null
  education_institution: string
  education_year: number
  legal_credentials: string | null
  experience_summary: string
  /** `YYYY-MM-DD`. */
  available_from: string | null
  /** What the applicant disclosed about a possible conflict of interest. */
  conflict_details: string | null
  consent_version: string
  consent_privacy_at: string
  reviewed_by: PersonRef | null
  /** Internal. */
  review_notes: string | null
  /** Internal: why the latest rejection or withdrawal. */
  status_reason: string | null
  /** What the applicant sees when they check on their application. */
  public_message: string | null
  invited_at: string | null
  referees: Referee[]
  files: ApplicationFile[]
  /** The history, oldest first. */
  events: ApplicationEvent[]
}

export interface ApplicationPage {
  applications: ApplicationSummary[]
  pagination: PageInfo
}

/** The filters of `GET /applications` (newest first, always). Unset keys are not sent. */
export interface ApplicationListQuery {
  page?: number
  limit?: number
  status?: string
  /** Sent only when it has at least 2 characters (the server refuses shorter). */
  q?: string
}

/** The body of `PATCH /applications/{id}`: send only what changed (at least one). */
export interface ApplicationUpdate {
  status?: ApplicationStatus
  review_notes?: string | null
  /** Required (2-2000 characters) when `status` is `rejected` or `withdrawn`. */
  status_reason?: string | null
  public_message?: string | null
}

/** The body of `POST /applications/{id}/invite`. */
export interface InviteApplicantBody {
  /** Assign the applicant's own focus areas that are still active. Needs `manage_paralegal_focus`: send `false` without it. */
  assign_focus_areas: boolean
}

/** The new account the invitation made (what the screen needs of the documented `user`). */
export interface InvitedApplicant {
  id: string
  email: string
  full_name: string
  role: string
  title: string | null
  status: string
}

export interface InviteApplicantResult {
  user: InvitedApplicant
  /** `false`: the account exists but the email failed: use "Resend invitation". */
  email_sent: boolean
  /** `false`: the account was made (and the email sent) but the link back to the application could not be saved. */
  linked: boolean
  /** The focus areas that were assigned. */
  focus_area_ids: string[]
}

export interface ApplicationFileLink {
  /** A signed link, good for ~5 minutes: open it at once, never keep it. */
  url: string
  expires_in_seconds: number
}

/* ---- reading the answers ------------------------------------------------------------------------- */

export function parseApplicationSummary(raw: unknown): ApplicationSummary | null {
  if (!isRecord(raw) || typeof raw.id !== 'string' || typeof raw.reference !== 'string') return null
  return {
    id: raw.id,
    reference: raw.reference,
    status: asString(raw.status),
    full_name: asString(raw.full_name),
    email: asString(raw.email),
    phone: asString(raw.phone),
    country: asString(raw.country),
    state: asString(raw.state),
    legal_qualification: asString(raw.legal_qualification),
    years_of_experience: asInt(raw.years_of_experience),
    availability: asString(raw.availability),
    created_at: asString(raw.created_at),
    updated_at: asString(raw.updated_at),
    reviewed_at: asStringOrNull(raw.reviewed_at),
    invited_profile_id: asStringOrNull(raw.invited_profile_id),
    focus_areas: parseFocusAreas(raw.focus_areas),
  }
}

function parseReferee(raw: unknown, index: number): Referee | null {
  if (!isRecord(raw)) return null
  return {
    position: asInt(raw.position, index + 1),
    full_name: asString(raw.full_name),
    email: asString(raw.email),
    phone: asStringOrNull(raw.phone),
    relationship: asString(raw.relationship),
    organization: asStringOrNull(raw.organization),
  }
}

function parseFile(raw: unknown): ApplicationFile | null {
  if (!isRecord(raw) || typeof raw.id !== 'string') return null
  return {
    id: raw.id,
    kind: asString(raw.kind),
    original_name: asString(raw.original_name),
    mime_type: asString(raw.mime_type),
    size_bytes: asInt(raw.size_bytes),
    created_at: asString(raw.created_at),
  }
}

function parseEvent(raw: unknown, index: number): ApplicationEvent | null {
  if (!isRecord(raw)) return null
  return {
    id: asInt(raw.id, index),
    created_at: asString(raw.created_at),
    event: asString(raw.event),
    from_status: asStringOrNull(raw.from_status),
    to_status: asStringOrNull(raw.to_status),
    reason: asStringOrNull(raw.reason),
    actor: parsePerson(raw.actor),
    profile_id: asStringOrNull(raw.profile_id),
  }
}

export function parseApplication(raw: unknown): Application | null {
  const summary = parseApplicationSummary(raw)
  if (!summary || !isRecord(raw)) return null
  return {
    ...summary,
    city: asStringOrNull(raw.city),
    languages: asStringArray(raw.languages),
    education_level: asString(raw.education_level),
    education_field: asStringOrNull(raw.education_field),
    education_institution: asString(raw.education_institution),
    education_year: asInt(raw.education_year),
    legal_credentials: asStringOrNull(raw.legal_credentials),
    experience_summary: asString(raw.experience_summary),
    available_from: asStringOrNull(raw.available_from),
    conflict_details: asStringOrNull(raw.conflict_details),
    consent_version: asString(raw.consent_version),
    consent_privacy_at: asString(raw.consent_privacy_at),
    reviewed_by: parsePerson(raw.reviewed_by),
    review_notes: asStringOrNull(raw.review_notes),
    status_reason: asStringOrNull(raw.status_reason),
    public_message: asStringOrNull(raw.public_message),
    invited_at: asStringOrNull(raw.invited_at),
    referees: asArray(raw.referees)
      .flatMap((r, i) => parseReferee(r, i) ?? [])
      .sort((a, b) => a.position - b.position),
    files: asArray(raw.files).flatMap((f) => parseFile(f) ?? []),
    events: asArray(raw.events).flatMap((e, i) => parseEvent(e, i) ?? []),
  }
}

function parseInvited(raw: unknown): InvitedApplicant | null {
  if (!isRecord(raw) || typeof raw.id !== 'string') return null
  return {
    id: raw.id,
    email: asString(raw.email),
    full_name: asString(raw.full_name),
    role: asString(raw.role),
    title: asStringOrNull(raw.title),
    status: asString(raw.status),
  }
}

/* ---- the service ---------------------------------------------------------------------------------- */

const applicationPath = (id: string) => `/applications/${encodeURIComponent(id)}`

/** The query as the server wants it: bounded, and without a search that is too short. */
export function applicationQuery(query: ApplicationListQuery) {
  return {
    page: clampPage(query.page),
    limit: clampLimit(query.limit),
    status: query.status,
    q: searchTerm(query.q),
  }
}

export function createApplicationsApi(client: HttpClient) {
  return {
    /** One page of applications, newest first. The page is exactly what the server cut. */
    async list(query: ApplicationListQuery = {}, signal?: AbortSignal): Promise<ApplicationPage> {
      const sent = applicationQuery(query)
      const data = await client.get<{ applications?: unknown; pagination?: unknown }>('/applications', { query: sent, signal })
      const applications = asArray(data?.applications).flatMap((row) => parseApplicationSummary(row) ?? [])
      return { applications, pagination: parsePageInfo(data?.pagination, applications.length, { page: sent.page, limit: sent.limit }) }
    },

    async get(id: string, signal?: AbortSignal): Promise<Application> {
      const data = await client.get<{ application?: unknown }>(applicationPath(id), { signal })
      const application = parseApplication(data?.application)
      if (!application) throw invalidResponse()
      return application
    },

    /** Move to another stage and/or write notes. Send only the fields that changed. Answers with the whole application again. */
    async update(id: string, body: ApplicationUpdate, signal?: AbortSignal): Promise<Application> {
      const data = await client.patch<{ application?: unknown }>(applicationPath(id), body, { signal })
      const application = parseApplication(data?.application)
      if (!application) throw invalidResponse()
      return application
    },

    /** A link to download one file: valid ~5 minutes. Hand it straight to `openFileLink`; never keep it. */
    async fileLink(id: string, fileId: string, signal?: AbortSignal): Promise<ApplicationFileLink> {
      const link = await getFileLink(client, `${applicationPath(id)}/files/${encodeURIComponent(fileId)}/link`, signal)
      return { url: link.url, expires_in_seconds: asInt(link.expires_in_seconds) }
    },

    /**
     * Invite an ACCEPTED applicant to become a paralegal: the backend creates the account and EMAILS the
     * person a one-time link (they choose their own password). `idempotencyKey` is required: hold one per
     * attempt (createIdempotencyKeeper) so a double click or a retry after a lost answer sends ONE email.
     */
    async invite(id: string, body: InviteApplicantBody, idempotencyKey: string, signal?: AbortSignal): Promise<InviteApplicantResult> {
      const data = await client.post<{ user?: unknown; email_sent?: unknown; linked?: unknown; focus_area_ids?: unknown }>(
        `${applicationPath(id)}/invite`,
        body,
        { idempotencyKey, signal },
      )
      const user = parseInvited(data?.user)
      if (!user) throw invalidResponse()
      return {
        user,
        // Only a plain `true` counts as sent / linked: a missing answer is not good news.
        email_sent: asBool(data?.email_sent, false),
        linked: asBool(data?.linked, false),
        focus_area_ids: asStringArray(data?.focus_area_ids),
      }
    },
  }
}

export type ApplicationsApi = ReturnType<typeof createApplicationsApi>
