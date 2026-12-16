
/* =========================================================
   CASEDIRA — RAILWAY API CLIENT
   API base: /api/v1
   Access tokens remain in memory only.
   Refresh tokens are handled by HttpOnly cookies.
   ========================================================= */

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

export interface Action {
  id: string
  label: string
  caseId: string
  progress: number
  late?: boolean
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

/* ---------------- CONFIGURATION ---------------- */

export const TURNSTILE_SITE_KEY =
  import.meta.env.VITE_TURNSTILE_SITE_KEY ||
  '0x4AAAAAAGvNo7It_iHzOJq7'

export const CONFIG = {
  API_BASE:
    import.meta.env.VITE_API_BASE_URL ||
    'https://csd-server-production.up.railway.app/api/v1',

  USE_MOCK: import.meta.env.VITE_USE_MOCK === 'true',

  TOKEN: null as string | null,

  TURNSTILE_SITE_KEY,
}

export function setAuthToken(token: string | null): void {
  CONFIG.TOKEN = token
}

/* ---------------- API ERROR HANDLING ---------------- */

export class ApiError extends Error {
  code: string
  status: number
  details?: unknown

  constructor(
    message: string,
    code: string,
    status: number,
    details?: unknown,
  ) {
    super(message)
    this.name = 'ApiError'
    this.code = code
    this.status = status
    this.details = details
  }
}

interface ApiEnvelope<T> {
  success: boolean
  data: T
}

interface ApiFailure {
  success: false
  error?: {
    code?: string
    message?: string
    details?: unknown
  }
}

/* ---------------- RESPONSE HANDLING ---------------- */

async function readResponse<T>(
  response: Response,
): Promise<T> {
  const text = await response.text()

  let json: unknown

  try {
    json = text ? JSON.parse(text) : null
  } catch {
    throw new ApiError(
      'The server returned an invalid response.',
      'INVALID_RESPONSE',
      response.status,
    )
  }

  if (!response.ok) {
    const failure = json as ApiFailure | null

    throw new ApiError(
      failure?.error?.message ||
        `Request failed (${response.status})`,
      failure?.error?.code || 'REQUEST_FAILED',
      response.status,
      failure?.error?.details,
    )
  }

  if (
    json &&
    typeof json === 'object' &&
    'success' in json
  ) {
    const envelope = json as ApiEnvelope<T>

    if (!envelope.success) {
      throw new ApiError(
        'The server rejected the request.',
        'REQUEST_REJECTED',
        response.status,
      )
    }

    return envelope.data
  }

  return json as T
}

/* ---------------- TOKEN REFRESH ---------------- */

let refreshPromise: Promise<string | null> | null = null

async function refreshAccessToken(): Promise<string | null> {
  if (refreshPromise) return refreshPromise

  refreshPromise = (async () => {
    const base = CONFIG.API_BASE.replace(/\/+$/, '')

    const response = await fetch(`${base}/auth/refresh`, {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({}),
    })

    const data = await readResponse<{
      access_token: string
      token_type: string
    }>(response)

    if (!data.access_token) {
      throw new ApiError(
        'The server did not return an access token.',
        'INVALID_REFRESH_RESPONSE',
        response.status,
      )
    }

    setAuthToken(data.access_token)

    return data.access_token
  })()

  try {
    return await refreshPromise
  } finally {
    refreshPromise = null
  }
}

/* ---------------- REQUEST CLIENT ---------------- */

interface RequestOptions {
  method?: string
  body?: unknown
  retryAuth?: boolean
  idempotencyKey?: string
}

async function request<T>(
  path: string,
  options: RequestOptions = {},
): Promise<T> {
  const base = CONFIG.API_BASE.replace(/\/+$/, '')
  const cleanPath = path.startsWith('/') ? path : `/${path}`

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  }

  if (CONFIG.TOKEN) {
    headers.Authorization = `Bearer ${CONFIG.TOKEN}`
  }

  if (options.idempotencyKey) {
    headers['Idempotency-Key'] = options.idempotencyKey
  }

  const response = await fetch(`${base}${cleanPath}`, {
    method: options.method ?? 'GET',
    credentials: 'include',
    headers,
    body:
      options.body !== undefined
        ? JSON.stringify(options.body)
        : undefined,
  })

  try {
    return await readResponse<T>(response)
  } catch (error) {
    if (
      error instanceof ApiError &&
      error.status === 401 &&
      error.code === 'TOKEN_EXPIRED' &&
      options.retryAuth !== false
    ) {
      const newToken = await refreshAccessToken()

      if (newToken) {
        return request<T>(path, {
          ...options,
          retryAuth: false,
        })
      }
    }

    throw error
  }
}

/* ---------------- HTTP HELPERS ---------------- */

const get = <T>(path: string) =>
  request<T>(path)

const post = <T>(path: string, body: unknown) =>
  request<T>(path, {
    method: 'POST',
    body,
  })

const patch = <T>(path: string, body: unknown) =>
  request<T>(path, {
    method: 'PATCH',
    body,
  })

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
    const token = await refreshAccessToken()

    if (!token) return null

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

function buildQuery(filters: object): string {
  const params = new URLSearchParams()

  for (const [key, value] of Object.entries(filters)) {
    if (value !== undefined && value !== '') {
      params.set(key, String(value))
    }
  }

  return params.toString()
}

async function getCases(
  filters: CaseFilters = {},
): Promise<{
  cases: Case[]
  pagination: Pagination
}> {
  const query = buildQuery(filters)

  const data = await get<{
    cases: BackendCase[]
    pagination: Pagination
  }>(`/cases${query ? `?${query}` : ''}`)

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
  const query = buildQuery(filters)

  return get(
    `/submissions${query ? `?${query}` : ''}`,
  )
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
 * The response shape of GET /focus-areas isn't documented yet, so this takes the list whether
 * it is bare or wrapped in an object (`{ focus_areas: [...] }`), and keeps the active ones.
 * Each entry only needs the `{ id, name }` that a case's own `focus_area` already has.
 */
async function getFocusAreas(): Promise<FocusArea[]> {
  const data = await get<unknown>('/focus-areas')

  const list: unknown[] = Array.isArray(data)
    ? data
    : data && typeof data === 'object'
      ? (Object.values(data).find(Array.isArray) ?? [])
      : []

  return list.flatMap((item) => {
    if (!item || typeof item !== 'object') return []
    const { id, name, active } = item as Record<string, unknown>
    return typeof id === 'string' && typeof name === 'string' && active !== false
      ? [{ id, name }]
      : []
  })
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

  actions: async (): Promise<Action[]> => [],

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
