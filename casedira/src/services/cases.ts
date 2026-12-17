import type { AssignmentBody, CaseCreateBody, CaseUpdateBody, NoteBody, StageBody } from '../forms/case.ts'
import type { HttpClient } from '../http/client.ts'
import { ApiError, describeFailure } from '../http/errors.ts'

/**
 * Everything the case page asks of the backend (one case, its notes and its timeline), and nothing
 * else. No React in here, and it takes the HTTP client as an argument, so the unit tests drive it
 * with a fake server.
 *
 *   POST  /cases                    open a case                       (create_cases + view_all_cases)
 *   GET   /cases/{id}               one case, in full                 (anyone who may see it, else 404)
 *   PATCH /cases/{id}               change it, or its stage           (edit_cases + a case you may edit)
 *   PUT   /cases/{id}/assignments   choose who works on it            (assign_cases)
 *   GET   /cases/{id}/timeline      notes and history, newest first
 *   GET   /cases/{id}/notes         the notes, newest first
 *   POST  /cases/{id}/notes         add a note                        (assigned paralegals; supervisors with edit_cases + view_all_cases)
 *   GET   /staff                    who could be assigned             (view_staff)
 *
 * The answers are data from outside: each parser keeps what it recognises and tolerates the rest
 * (a missing or null field, an enum value this app has not heard of). Names keep the API's
 * snake_case, so a field here is the field in the OpenAPI document and in the server's `details`.
 */

/* ------------------------------------------------------------------ types */

/** A person as the API names one. `full_name` is `null` when the signed-in person may not see staff profiles. */
export interface PersonRef {
  id: string
  full_name: string | null
}

export interface CaseAssignee extends PersonRef {
  /** `lead` or `support`. */
  role: string
}

export interface FocusAreaRef {
  id: string
  name: string
  /** `false`: the focus area has been retired. */
  active: boolean
}

/** One entry of a case's history. `event` is one of the documented types, or a newer one this app does not know. */
export interface CaseEvent {
  id: number
  created_at: string
  event: string
  from_value: string | null
  to_value: string | null
  reason: string | null
  detail: string | null
  /** `null`: the server did it. */
  actor: PersonRef | null
  /** The paralegal an assignment event is about. */
  profile: PersonRef | null
}

export interface CaseRecord {
  id: string
  reference: string
  /** `open`, `on_hold` or `closed` (a string: a value this app does not know is shown, not hidden). */
  status: string
  outcome: string | null
  title: string
  client_name: string
  organization_name: string | null
  focus_area: FocusAreaRef | null
  is_urgent: boolean
  safety_concern: boolean
  deadline_date: string | null
  lead: PersonRef | null
  /** Everyone on the case, the lead first. */
  assignees: CaseAssignee[]
  created_at: string
  updated_at: string
  closed_at: string | null
  closing_notes: string | null
  closed_by: PersonRef | null
  description: string
  client_type: string
  client_email: string | null
  client_phone: string | null
  preferred_contact_method: string
  preferred_language: string
  safe_to_leave_message: boolean
  client_country: string
  client_state: string
  client_city: string | null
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
  /** Sensitive. */
  prior_actions: string | null
  people_affected: number | null
  desired_outcome: string | null
  /** The submission this case was made from. `reference` is `null` when the person may not see submissions. */
  source_submission: { id: string; reference: string | null } | null
  created_by: PersonRef | null
  /** The whole history, oldest first (the timeline merges only the latest 500 of it). */
  events: CaseEvent[]
  /** How many parties the case lists (the parties themselves are on their own tab). */
  party_count: number
}

export interface CaseNote {
  id: string
  /** `note`, `client_contact`, `court`, `research` or `other`. */
  kind: string
  body: string
  /** When it happened. */
  occurred_at: string
  /** When it was written (set by the database). */
  created_at: string
  author: PersonRef | null
}

export type TimelineItem =
  | { type: 'note'; at: string; note: CaseNote }
  | { type: 'event'; at: string; event: CaseEvent }

/** The server's paging (`pagination` in every list answer). */
export interface PageInfo {
  page: number
  limit: number
  total: number
  total_pages: number
}

export interface NotesPage {
  notes: CaseNote[]
  pagination: PageInfo
}

export interface TimelinePage {
  items: TimelineItem[]
  /** `true`: older entries exist than the ones merged (the notes list and the case's own history have them all). */
  truncated: boolean
  pagination: PageInfo
}

/** A person who could be put on a case: an active paralegal (`GET /staff?role=paralegal&status=active`). */
export interface AssignablePerson {
  id: string
  full_name: string
  email: string | null
}

export interface NotesQuery {
  page: number
  limit: number
  /** One of the five kinds, or `undefined` for all of them. */
  kind?: string
}

export interface TimelineQuery {
  page: number
  limit: number
}

/* ------------------------------------------------------------------ parsing */

type Raw = Record<string, unknown>

const isRaw = (value: unknown): value is Raw => !!value && typeof value === 'object' && !Array.isArray(value)
const text = (value: unknown): string | null => (typeof value === 'string' ? value : null)
const textOr = (value: unknown, fallback = ''): string => (typeof value === 'string' ? value : fallback)
const integer = (value: unknown): number | null => (typeof value === 'number' && Number.isInteger(value) ? value : null)

function parsePerson(raw: unknown): PersonRef | null {
  if (!isRaw(raw) || typeof raw.id !== 'string' || raw.id === '') return null
  return { id: raw.id, full_name: text(raw.full_name) }
}

function parseFocusArea(raw: unknown): FocusAreaRef | null {
  if (!isRaw(raw) || typeof raw.id !== 'string') return null
  return { id: raw.id, name: textOr(raw.name, 'A focus area'), active: raw.active !== false }
}

export function parseEvent(raw: unknown): CaseEvent | null {
  if (!isRaw(raw)) return null
  const id = integer(raw.id)
  if (id === null || typeof raw.event !== 'string') return null
  return {
    id,
    created_at: textOr(raw.created_at),
    event: raw.event,
    from_value: text(raw.from_value),
    to_value: text(raw.to_value),
    reason: text(raw.reason),
    detail: text(raw.detail),
    actor: parsePerson(raw.actor),
    profile: parsePerson(raw.profile),
  }
}

export function parseNote(raw: unknown): CaseNote | null {
  if (!isRaw(raw) || typeof raw.id !== 'string' || typeof raw.body !== 'string') return null
  return {
    id: raw.id,
    kind: textOr(raw.kind, 'note'),
    body: raw.body,
    occurred_at: textOr(raw.occurred_at, textOr(raw.created_at)),
    created_at: textOr(raw.created_at),
    author: parsePerson(raw.author),
  }
}

function parseList<T>(raw: unknown, parseOne: (item: unknown) => T | null): T[] {
  if (!Array.isArray(raw)) return []
  return raw.flatMap((item) => {
    const parsed = parseOne(item)
    return parsed ? [parsed] : []
  })
}

/** A case from `{ case: {...} }`'s inner object. `null` when it is not even a case (no id). */
export function parseCase(raw: unknown): CaseRecord | null {
  if (!isRaw(raw) || typeof raw.id !== 'string' || raw.id === '') return null
  const assignees = parseList(raw.assignees, (item) => {
    const person = parsePerson(item)
    return person ? { ...person, role: textOr((item as Raw).role, 'support') } : null
  })
  const source = isRaw(raw.source_submission) && typeof raw.source_submission.id === 'string' ? raw.source_submission : null

  return {
    id: raw.id,
    reference: textOr(raw.reference),
    status: textOr(raw.status),
    outcome: text(raw.outcome),
    title: textOr(raw.title),
    client_name: textOr(raw.client_name),
    organization_name: text(raw.organization_name),
    focus_area: parseFocusArea(raw.focus_area),
    is_urgent: raw.is_urgent === true,
    safety_concern: raw.safety_concern === true,
    deadline_date: text(raw.deadline_date),
    lead: parsePerson(raw.lead),
    assignees,
    created_at: textOr(raw.created_at),
    updated_at: textOr(raw.updated_at),
    closed_at: text(raw.closed_at),
    closing_notes: text(raw.closing_notes),
    closed_by: parsePerson(raw.closed_by),
    description: textOr(raw.description),
    client_type: textOr(raw.client_type),
    client_email: text(raw.client_email),
    client_phone: text(raw.client_phone),
    preferred_contact_method: textOr(raw.preferred_contact_method),
    preferred_language: textOr(raw.preferred_language),
    safe_to_leave_message: raw.safe_to_leave_message === true,
    client_country: textOr(raw.client_country),
    client_state: textOr(raw.client_state),
    client_city: text(raw.client_city),
    incident_date: text(raw.incident_date),
    incident_ongoing: raw.incident_ongoing === true,
    incident_country: textOr(raw.incident_country),
    incident_state: textOr(raw.incident_state),
    incident_city: text(raw.incident_city),
    other_parties: text(raw.other_parties),
    urgency_reason: text(raw.urgency_reason),
    safety_details: text(raw.safety_details),
    already_in_court: raw.already_in_court === true,
    prior_actions: text(raw.prior_actions),
    people_affected: integer(raw.people_affected),
    desired_outcome: text(raw.desired_outcome),
    source_submission: source ? { id: source.id as string, reference: text(source.reference) } : null,
    created_by: parsePerson(raw.created_by),
    events: parseList(raw.events, parseEvent),
    party_count: Array.isArray(raw.parties) ? raw.parties.length : 0,
  }
}

/** `pagination`, or what a list of `count` rows on one page would say when the server leaves it out. */
export function parsePageInfo(raw: unknown, fallbackLimit: number, count: number): PageInfo {
  const r = isRaw(raw) ? raw : {}
  const positive = (value: unknown, fallback: number) =>
    typeof value === 'number' && Number.isFinite(value) && value >= 0 ? Math.trunc(value) : fallback
  const page = Math.max(1, positive(r.page, 1))
  const limit = Math.max(1, positive(r.limit, fallbackLimit))
  const total = positive(r.total, count)
  return { page, limit, total, total_pages: positive(r.total_pages, Math.ceil(total / limit)) }
}

const invalidResponse = () =>
  new ApiError(describeFailure({ status: 200, code: 'INVALID_RESPONSE' }), 'INVALID_RESPONSE', 200)

/** `{ case: {...} }` -> the case, or an "answer could not be read" error. */
function caseFrom(data: unknown): CaseRecord {
  const record = isRaw(data) ? parseCase(data.case) : null
  if (!record) throw invalidResponse()
  return record
}

/** `GET /staff` is read a page at a time (at most 100). Paralegals are a few pages at most. */
const STAFF_PAGE_SIZE = 100
const MAX_STAFF_PAGES = 5

/* ------------------------------------------------------------------ the service */

export function createCasesApi(client: HttpClient) {
  const caseUrl = (id: string) => `/cases/${encodeURIComponent(id)}`

  return {
    /** One case, in full. A case the person may not see is a `404` (an `ApiError` of kind `not_found`). */
    async get(id: string, signal?: AbortSignal): Promise<CaseRecord> {
      return caseFrom(await client.get<unknown>(caseUrl(id), { signal }))
    },

    /**
     * Open a case directly (a walk-in client). `idempotencyKey` is required: hold one per form
     * (createIdempotencyKeeper) so a double click or a retry after a lost answer opens ONE case.
     */
    async create(body: CaseCreateBody, idempotencyKey: string, signal?: AbortSignal): Promise<CaseRecord> {
      return caseFrom(await client.post<unknown>('/cases', body, { idempotencyKey, signal }))
    },

    /** Change fields and/or the stage. Send only what changed; the answer is the whole case again. */
    async update(id: string, body: CaseUpdateBody | StageBody, signal?: AbortSignal): Promise<CaseRecord> {
      return caseFrom(await client.patch<unknown>(caseUrl(id), body, { signal }))
    },

    /** Replace the whole set of people on the case. The answer is the whole case again. */
    async assign(id: string, body: AssignmentBody, signal?: AbortSignal): Promise<CaseRecord> {
      return caseFrom(await client.put<unknown>(`${caseUrl(id)}/assignments`, body, { signal }))
    },

    async listNotes(id: string, query: NotesQuery, signal?: AbortSignal): Promise<NotesPage> {
      const data = await client.get<{ notes?: unknown; pagination?: unknown }>(`${caseUrl(id)}/notes`, {
        query: { page: query.page, limit: query.limit, kind: query.kind },
        signal,
      })
      // A list that is not a list is a wrong server, not "no notes": these are legal records.
      if (!isRaw(data) || !Array.isArray(data.notes)) throw invalidResponse()
      const notes = parseList(data.notes, parseNote)
      return { notes, pagination: parsePageInfo(data.pagination, query.limit, notes.length) }
    },

    /** Notes can never be edited or deleted, so there is no update or delete here. */
    async addNote(id: string, body: NoteBody, idempotencyKey: string, signal?: AbortSignal): Promise<CaseNote> {
      const data = await client.post<{ note?: unknown }>(`${caseUrl(id)}/notes`, body, { idempotencyKey, signal })
      const note = isRaw(data) ? parseNote(data.note) : null
      if (!note) throw invalidResponse()
      return note
    },

    async timeline(id: string, query: TimelineQuery, signal?: AbortSignal): Promise<TimelinePage> {
      const data = await client.get<{ items?: unknown; truncated?: unknown; pagination?: unknown }>(
        `${caseUrl(id)}/timeline`,
        { query: { page: query.page, limit: query.limit }, signal },
      )
      if (!isRaw(data) || !Array.isArray(data.items)) throw invalidResponse()
      const items = parseList<TimelineItem>(data.items, (raw) => {
        if (!isRaw(raw)) return null
        if (raw.type === 'note') {
          const note = parseNote(raw.note)
          return note ? { type: 'note', at: textOr(raw.at, note.occurred_at), note } : null
        }
        if (raw.type === 'event') {
          const event = parseEvent(raw.event)
          return event ? { type: 'event', at: textOr(raw.at, event.created_at), event } : null
        }
        return null // a kind of entry this app does not know
      })
      return { items, truncated: data.truncated === true, pagination: parsePageInfo(data.pagination, query.limit, items.length) }
    },

    /**
     * The active paralegals a case can be assigned to (`GET /staff?role=paralegal&status=active`,
     * which needs `view_staff`). Read page by page; `truncated` is true if there are more than were read.
     */
    async assignablePeople(signal?: AbortSignal): Promise<{ people: AssignablePerson[]; truncated: boolean }> {
      const people: AssignablePerson[] = []
      let totalPages: number
      let page = 1
      do {
        const data = await client.get<{ staff?: unknown; pagination?: { total_pages?: unknown } }>('/staff', {
          query: { role: 'paralegal', status: 'active', limit: STAFF_PAGE_SIZE, page },
          signal,
        })
        for (const raw of Array.isArray(data?.staff) ? data.staff : []) {
          if (!isRaw(raw) || typeof raw.id !== 'string' || typeof raw.full_name !== 'string') continue
          // The server filtered already; a row that says otherwise is not offered.
          if (raw.role !== undefined && raw.role !== 'paralegal') continue
          if (raw.status !== undefined && raw.status !== 'active') continue
          people.push({ id: raw.id, full_name: raw.full_name, email: text(raw.email) })
        }
        totalPages = typeof data?.pagination?.total_pages === 'number' ? data.pagination.total_pages : 1
        page += 1
      } while (page <= totalPages && page <= MAX_STAFF_PAGES)
      return { people, truncated: totalPages > MAX_STAFF_PAGES }
    },
  }
}

export type CasesApi = ReturnType<typeof createCasesApi>
