/* =========================================================
   CASEDIRA: API DATA LAYER
   The HTTP client, its configuration and its error type live in
   src/http (see CLAUDE.md, "API layer"). This file holds the
   typed calls and the mapping of the backend's records to the
   shapes the screens use.
   Access tokens stay in memory only; the refresh token is the
   backend's httpOnly cookie.
   ========================================================= */

import { addDaysIso } from './format'
import { API_BASE_URL, ApiError, TURNSTILE_SITE_KEY, http, type RequestOptions } from './http'

/* ---------------- GENERAL TYPES ---------------- */

export type Tone = '' | 'b' | 'w' | 'ok'

export interface TimelineEntry {
  t: string
  d: string
}

export interface Case {
  id: string
  reference?: string
  client: string
  community: string
  cat: string
  issue: string
  stage?: string
  status: string
  tone: Tone
  progress?: number
  date?: string
  deadlineDate?: string | null
  timeline: TimelineEntry[]
  urgent?: boolean
  safetyConcern?: boolean
  lead?: {
    id: string
    full_name: string | null
  } | null
}

export interface DashboardData {
  active?: number
  completed?: number
  pending?: number
  health?: number
  weekDelta?: string
  summary: string
}

export interface QueueOp {
  id: string
  type: 'followup'
  caseId: string
  payload: { text: string }
  createdAt: string
  attempts: number
  state: 'pending' | 'failed'
  reason?: string
}

export interface SyncResult {
  id: string
  status: 'ok' | 'rejected' | 'conflict'
  reason?: string
}

/* ---------------- AUTHENTICATION TYPES ---------------- */

export interface StaffUser {
  id: string
  email: string
  full_name: string
  role: string
  title?: string | null
  status: string
  permissions: Record<string, boolean>
}

export interface AuthSession {
  access_token: string
  token_type: string
  expires_in?: number
  expires_at?: number
  user: StaffUser
}

/* ---------------- SUBMISSION TYPES ---------------- */

export interface Submission {
  id: string
  reference: string
  status: string
  submitter_type: string
  submitter_name: string
  organization_name: string | null
  title: string
  focus_area: {
    id: string
    name: string
    active: boolean
  } | null
  is_urgent: boolean
  safety_concern: boolean
  deadline_date: string | null
  conflict_check: string
  created_at: string
  updated_at: string
  reviewed_at: string | null
}

export interface Pagination {
  page: number
  limit: number
  total: number
  total_pages: number
}

/* ---------------- CASE EVENT TYPES ---------------- */

export interface CaseEvent {
  id: number
  created_at: string
  event: string
  from_value: string | null
  to_value: string | null
  reason: string | null
  detail: string | null
  actor: {
    id: string
    full_name: string | null
  } | null
  profile: {
    id: string
    full_name: string | null
  } | null
}

/* ---------------- BACKEND CASE TYPES ---------------- */

interface BackendCase {
  id: string
  reference: string
  status: 'open' | 'on_hold' | 'closed'
  outcome: string | null
  title: string
  client_name: string
  organization_name: string | null
  focus_area: {
    id: string
    name: string
    active: boolean
  } | null
  is_urgent: boolean
  safety_concern: boolean
  deadline_date: string | null
  lead: {
    id: string
    full_name: string | null
  } | null
  assignees: Array<{
    id: string
    full_name: string | null
    role: string
  }>
  created_at: string
  updated_at: string
  closed_at: string | null
}

/* ---------------- DETAILED CASE TYPE ---------------- */

export interface CaseDetail extends BackendCase {
  closing_notes: string | null
  closed_by: {
    id: string
    full_name: string | null
  } | null

  description: string | null

  client_type: string
  client_email: string | null
  client_phone: string | null
  preferred_contact_method: string | null
  preferred_language: string | null
  safe_to_leave_message: boolean | null

  client_country: string | null
  client_state: string | null
  client_city: string | null

  incident_date: string | null
  incident_ongoing: boolean | null
  incident_country: string | null
  incident_state: string | null
  incident_city: string | null

  other_parties: string | null
  urgency_reason: string | null
  safety_details: string | null
  already_in_court: boolean | null
  prior_actions: string | null
  people_affected: number | null
  desired_outcome: string | null

  source_submission: {
    id: string
    reference: string
  } | null

  created_by: {
    id: string
    full_name: string | null
  } | null

  parties: unknown[]
  events: CaseEvent[]
}

/* ---------------- CONFIGURATION AND HTTP ---------------- */

// Re-exported so the rest of the app has one place to import them from.
export { API_BASE_URL, ApiError, TURNSTILE_SITE_KEY }

/** Hold (or drop, with `null`) the access token. It lives in memory only. */
export function setAuthToken(token: string | null): void {
  http.setToken(token)
}

const get = <T>(path: string, options?: RequestOptions) => http.get<T>(path, options)

const post = <T>(path: string, body: unknown, options?: RequestOptions) =>
  http.post<T>(path, body, options)

/* ---------------- BACKEND CASE MAPPING ---------------- */

function mapCase(record: BackendCase): Case {
  const tone: Tone = record.safety_concern
    ? 'b'
    : record.is_urgent
      ? 'w'
      : ''

  const status =
    record.status === 'open'
      ? 'Open'
      : record.status === 'on_hold'
        ? 'On hold'
        : 'Closed'

  return {
    id: record.id,
    reference: record.reference,
    client:
      record.client_name ||
      record.organization_name ||
      'Unnamed client',
    community: '—',
    cat: record.focus_area?.name || 'Unassigned',
    issue: record.title,
    status,
    tone,
    date: record.created_at,
    deadlineDate: record.deadline_date,
    timeline: [],
    urgent: record.is_urgent,
    safetyConcern: record.safety_concern,
    lead: record.lead,
  }
}

/* ---------------- AUTHENTICATION API ---------------- */

async function login(
  email: string,
  password: string,
): Promise<AuthSession> {
  const data = await post<AuthSession>('/auth/login', {
    email,
    password,
  })

  setAuthToken(data.access_token)

  return data
}

async function restoreSession(): Promise<AuthSession | null> {
  try {
    // POST /auth/refresh with the httpOnly cookie; throws if there is no session.
    const token = await http.refresh()

    const data = await get<{ user: StaffUser }>('/auth/me')

    return {
      access_token: token,
      token_type: 'Bearer',
      user: data.user,
    }
  } catch (error) {
    if (
      error instanceof ApiError &&
      error.status === 401
    ) {
      setAuthToken(null)
      return null
    }

    throw error
  }
}

async function me(): Promise<StaffUser> {
  const data = await get<{ user: StaffUser }>('/auth/me')
  return data.user
}

async function logout(): Promise<void> {
  try {
    await post('/auth/logout', {})
  } finally {
    setAuthToken(null)
  }
}

/* ---------------- CASES API ---------------- */

export interface CaseFilters {
  status?: string
  focus_area_id?: string
  urgent?: boolean
  safety?: boolean
  assigned_to?: string
  no_lead?: boolean
  q?: string
  sort?: 'newest' | 'oldest' | 'priority' | 'deadline'
  page?: number
  limit?: number
}

async function getCases(
  filters: CaseFilters = {},
  signal?: AbortSignal,
): Promise<{
  cases: Case[]
  pagination: Pagination
}> {
  const data = await get<{
    cases: BackendCase[]
    pagination: Pagination
  }>('/cases', { query: filters, signal })

  return {
    cases: data.cases.map(mapCase),
    pagination: data.pagination,
  }
}

async function getCase(id: string): Promise<CaseDetail> {
  const data = await get<{ case: CaseDetail }>(
    `/cases/${encodeURIComponent(id)}`,
  )

  return data.case
}

/* ---------------- SUBMISSIONS API ---------------- */

async function getSubmissions(
  filters: Record<string, string | boolean | number | undefined> = {},
): Promise<{
  submissions: Submission[]
  pagination: Pagination
}> {
  return get('/submissions', { query: filters })
}

/* ---------------- CASE OVERVIEW ---------------- */

/** Whole-caseload totals, independent of the page, search or category being viewed. */
export interface CaseOverview {
  total: number
  open: number
  onHold: number
  closed: number
  urgent: number
  safety: number
}

/**
 * The server reports counts only through `pagination.total`, so each number is one request for
 * a single row. They are fetched together, once per load, not once per page.
 */
async function getCaseOverview(): Promise<CaseOverview> {
  const count = async (filters: CaseFilters) =>
    (await getCases({ ...filters, limit: 1 })).pagination.total

  const [total, open, onHold, closed, urgent, safety] = await Promise.all([
    count({}),
    count({ status: 'open' }),
    count({ status: 'on_hold' }),
    count({ status: 'closed' }),
    count({ urgent: true }),
    count({ safety: true }),
  ])

  return { total, open, onHold, closed, urgent, safety }
}

/* ---------------- FOCUS AREAS API ---------------- */

export interface FocusArea {
  id: string
  name: string
}

/**
 * GET /focus-areas?active=true -> `{ focus_areas: [{ id, name, description, active, created_at }] }`
 * (the OpenAPI document; `?active=true` is the one for pickers). Each entry only needs the
 * `{ id, name }` that a case's own `focus_area` already has. Entries are still checked, because
 * the response is data from outside.
 */
async function getFocusAreas(): Promise<FocusArea[]> {
  const data = await get<{ focus_areas?: unknown }>('/focus-areas', { query: { active: true } })
  const list = Array.isArray(data?.focus_areas) ? data.focus_areas : []

  return list.flatMap((item: unknown) => {
    if (!item || typeof item !== 'object') return []
    const { id, name, active } = item as Record<string, unknown>
    return typeof id === 'string' && typeof name === 'string' && active !== false
      ? [{ id, name }]
      : []
  })
}

/* ---------------- TASKS: the overdue count ---------------- */

/**
 * "My overdue tasks": `GET /tasks?assigned_to=me&status=open&due_to=<yesterday>`. The documentation
 * says the server never decides what "today" is, the caller does, so `due_to` is yesterday's
 * calendar date in this browser's timezone. The count is the page's `pagination.total` (limit 1).
 */
async function getOverdueTaskCount(): Promise<number> {
  const data = await get<{ pagination?: { total?: unknown } }>('/tasks', {
    query: { assigned_to: 'me', status: 'open', due_to: addDaysIso(-1), limit: 1 },
  })
  const total = data?.pagination?.total
  return typeof total === 'number' && Number.isFinite(total) && total > 0 ? total : 0
}

/* ---------------- API EXPORT ---------------- */

export const api = {
  /* Authentication */
  login,
  logout,
  restoreSession,
  me,

  /* Cases */
  cases: async (filters?: CaseFilters) =>
    (await getCases(filters)).cases,

  casesPage: getCases,
  caseOverview: getCaseOverview,
  caseDetails: getCase,

  /* Submissions */
  submissions: getSubmissions,

  /* Focus areas */
  focusAreas: getFocusAreas,

  /* Unsupported legacy operations.
     These deliberately do not call undocumented endpoints. */

  dash: async (): Promise<DashboardData> => ({
    summary: 'Dashboard statistics are not yet connected.',
  }),

  /* Tasks */
  overdueTaskCount: getOverdueTaskCount,

  sync: async (
    _ops: QueueOp[],
  ): Promise<{ results: SyncResult[] }> => {
    throw new Error(
      'Offline synchronisation is not yet supported by the backend.',
    )
  },

  draft: async (
    _id: string,
    _lang: string,
  ): Promise<{ text: string }> => {
    throw new Error(
      'AI follow-up drafting is not yet supported by the backend.',
    )
  },

  saveFollowup: async (
    _id: string,
    _text: string,
  ): Promise<{ ok: boolean }> => {
    throw new Error(
      'Follow-up submission is not yet connected to the backend.',
    )
  },

  ask: async (
    _question: string,
  ): Promise<{ answer: string }> => {
    throw new Error(
      'The AI assistant endpoint is not yet available.',
    )
  },
}
