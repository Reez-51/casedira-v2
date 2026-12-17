// Run with: npm test
// The applications service against a scripted fake server: no network. Each assertion is something the
// OpenAPI document says about GET /applications, GET /applications/{id}, PATCH /applications/{id},
// GET /applications/{id}/files/{fileId}/link and POST /applications/{id}/invite.
import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { createHttpClient } from '../src/http/client.ts'
import { ApiError, fieldErrors } from '../src/http/errors.ts'
import { applicationQuery, createApplicationsApi } from '../src/services/applications.ts'

interface Reply {
  status?: number
  json?: unknown
  headers?: Record<string, string>
  network?: boolean
}
interface Call {
  url: string
  method: string
  headers: Record<string, string>
  body: string | undefined
  credentials?: string
}

const ok = (data: unknown, status = 200, headers?: Record<string, string>): Reply => ({ status, json: { success: true, data }, headers })
const fail = (status: number, code: string, message = 'm', details?: unknown, headers?: Record<string, string>): Reply => ({
  status,
  json: { success: false, error: { code, message, ...(details ? { details } : {}) }, timestamp: 'now' },
  headers,
})

function setup(script: Reply[], fallback: Reply = ok({})) {
  const calls: Call[] = []
  const fetch = async (url: string, init: RequestInit = {}) => {
    calls.push({
      url,
      method: init.method ?? 'GET',
      headers: { ...(init.headers as Record<string, string>) },
      body: init.body as string | undefined,
      credentials: init.credentials,
    })
    const reply = script.shift() ?? fallback
    if (reply.network) throw new TypeError('fetch failed')
    return new Response(reply.json === undefined ? null : JSON.stringify(reply.json), { status: reply.status ?? 200, headers: reply.headers })
  }
  const http = createHttpClient({ baseUrl: 'https://api.example.test/api/v1', fetch, sleep: async () => {} })
  http.setToken('staff-access-token')
  return { api: createApplicationsApi(http), calls }
}

const header = (call: Call, name: string) => Object.entries(call.headers).find(([k]) => k.toLowerCase() === name.toLowerCase())?.[1]

const KEY = '7d9e2f3a-1b4c-4d5e-8f6a-9b0c1d2e3f4a'
const ID = '3d6f9a2b-5c18-4e7a-9b04-6a1c2d3e4f50'
const FILE_ID = '8a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d'
const AREA = { id: '3f2b8c1e-9d4a-4f6b-8a2e-1c5d7e9f0a3b', name: 'Land', active: true }

/** The documented example row of GET /applications. */
const ROW = {
  id: ID,
  reference: 'PA-2026-7K3F9Q',
  status: 'pending',
  full_name: 'Ngozi Okafor',
  email: 'ngozi@example.com',
  phone: '+2348035550142',
  country: 'NG',
  state: 'Lagos',
  legal_qualification: 'law_graduate',
  years_of_experience: 3,
  availability: 'part_time',
  created_at: '2026-12-10T09:00:00.000Z',
  updated_at: '2026-12-10T09:00:00.000Z',
  reviewed_at: null,
  invited_profile_id: null,
  focus_areas: [AREA],
}

/** The documented example of GET /applications/{id}. */
const FULL = {
  ...ROW,
  city: 'Ikeja',
  languages: ['en', 'yo'],
  education_level: 'bachelors',
  education_field: 'Law',
  education_institution: 'University of Lagos',
  education_year: 2019,
  legal_credentials: 'LLB 2019',
  experience_summary: 'Three years assisting at a community legal clinic in Lagos.',
  available_from: null,
  conflict_details: null,
  consent_version: '2026-12-v1',
  consent_privacy_at: '2026-12-10T09:00:00.000Z',
  reviewed_by: null,
  review_notes: null,
  status_reason: null,
  public_message: null,
  invited_at: null,
  referees: [
    { position: 1, full_name: 'Chidi Okoro', email: 'chidi@example.com', phone: '+2348025550111', relationship: 'Former supervisor', organization: 'Lagos Legal Aid' },
    { position: 2, full_name: 'Amaka Obi', email: 'amaka@example.com', phone: null, relationship: 'Lecturer', organization: null },
  ],
  files: [{ id: FILE_ID, kind: 'cv', original_name: 'My CV.pdf', mime_type: 'application/pdf', size_bytes: 200000, created_at: '2026-12-10T09:00:00.000Z' }],
  events: [{ id: 1, created_at: '2026-12-10T09:00:00.000Z', event: 'submitted', from_status: null, to_status: 'pending', reason: null, actor: null, profile_id: null }],
}

describe('list  (GET /applications)', () => {
  it('asks for the page with the documented query names, the token and the cookie setting', async () => {
    const { api, calls } = setup([ok({ applications: [ROW], pagination: { page: 3, limit: 20, total: 41, total_pages: 3 } })])
    await api.list({ page: 3, limit: 20, status: 'processing', q: 'okafor' })
    const [c] = calls
    assert.equal(c.method, 'GET')
    const url = new URL(c.url)
    assert.equal(url.origin + url.pathname, 'https://api.example.test/api/v1/applications')
    assert.deepEqual(Object.fromEntries(url.searchParams), { page: '3', limit: '20', status: 'processing', q: 'okafor' })
    assert.equal(header(c, 'Authorization'), 'Bearer staff-access-token')
    assert.equal(c.credentials, 'include')
  })

  it('never sends a 1-character search (the server refuses it) and keeps the paging inside the documented bounds', () => {
    assert.equal(applicationQuery({ q: 'a' }).q, undefined)
    assert.equal(applicationQuery({ q: ' ab ' }).q, 'ab')
    assert.equal(applicationQuery({ page: 0 }).page, 1)
    assert.equal(applicationQuery({ limit: 1000 }).limit, 100)
  })

  it('reads the documented example, with the server\'s own paging, and leaves the order alone', async () => {
    const second = { ...ROW, id: 'b', reference: 'PA-2', created_at: '2026-01-01T00:00:00.000Z' }
    const { api } = setup([ok({ applications: [ROW, second], pagination: { page: 1, limit: 20, total: 2, total_pages: 1 } })])
    const page = await api.list()
    assert.deepEqual(page.applications, [ROW, second])
    assert.deepEqual(page.pagination, { page: 1, limit: 20, total: 2, total_pages: 1 })
  })

  it('a page past the end is an empty list with the real total', async () => {
    const { api } = setup([ok({ applications: [], pagination: { page: 5, limit: 20, total: 12, total_pages: 1 } })])
    const page = await api.list({ page: 5 })
    assert.equal(page.applications.length, 0)
    assert.equal(page.pagination.total, 12)
  })

  it('tolerates rubbish: rows without an id are dropped, a retired focus area stays flagged, an unknown stage stays text', async () => {
    const { api } = setup([
      ok({
        applications: [null, { full_name: 'no id' }, { ...ROW, status: 'on_hold', focus_areas: [{ ...AREA, active: false }, { name: 'no id' }, 'x'], years_of_experience: '3' }],
      }),
    ])
    const { applications } = await api.list()
    assert.equal(applications.length, 1)
    assert.equal(applications[0].status, 'on_hold')
    assert.deepEqual(applications[0].focus_areas, [{ ...AREA, active: false }])
    assert.equal(applications[0].years_of_experience, 0)
  })

  it('403 and 400 are ApiErrors', async () => {
    const denied = setup([fail(403, 'INSUFFICIENT_PERMISSIONS')])
    await assert.rejects(denied.api.list(), (e: ApiError) => e.kind === 'forbidden')
    const bad = setup([fail(400, 'VALIDATION_ERROR', 'Validation failed', [{ field: 'status', message: 'Not a stage' }])])
    await assert.rejects(bad.api.list({ status: 'x' }), (e: ApiError) => fieldErrors(e).status === 'Not a stage')
  })
})

describe('get  (GET /applications/{id})', () => {
  it('reads the documented example in full: both referees, the file and the history', async () => {
    const { api, calls } = setup([ok({ application: FULL })])
    const a = await api.get(ID)
    assert.equal(new URL(calls[0].url).pathname, `/api/v1/applications/${ID}`)
    assert.deepEqual(a, FULL)
  })

  it('puts the referees in order, whatever order they came in', async () => {
    const { api } = setup([ok({ application: { ...FULL, referees: [...FULL.referees].reverse() } })])
    assert.deepEqual((await api.get(ID)).referees.map((r) => r.position), [1, 2])
  })

  it('reads an invited application and a history with who did what (a name can be null)', async () => {
    const full = {
      ...FULL,
      status: 'accepted',
      invited_profile_id: 'u9',
      invited_at: '2026-12-14T10:00:00.000Z',
      reviewed_by: { id: 'u1', full_name: null },
      status_reason: 'Reason',
      events: [
        { id: 1, created_at: '2026-12-10T09:00:00.000Z', event: 'submitted', from_status: null, to_status: 'pending', reason: null, actor: null, profile_id: null },
        { id: 2, created_at: '2026-12-14T10:00:00.000Z', event: 'invited', from_status: null, to_status: null, reason: null, actor: { id: 'u1', full_name: 'Sam' }, profile_id: 'u9' },
      ],
    }
    const { api } = setup([ok({ application: full })])
    const a = await api.get(ID)
    assert.equal(a.invited_profile_id, 'u9')
    assert.equal(a.invited_at, '2026-12-14T10:00:00.000Z')
    assert.deepEqual(a.reviewed_by, { id: 'u1', full_name: null })
    assert.equal(a.events[1].profile_id, 'u9')
    assert.equal(a.events[0].actor, null)
  })

  it('404 NOT_FOUND, and an answer without an application is an INVALID_RESPONSE', async () => {
    const gone = setup([fail(404, 'NOT_FOUND')])
    await assert.rejects(gone.api.get(ID), (e: ApiError) => e.kind === 'not_found')
    const empty = setup([ok({})])
    await assert.rejects(empty.api.get(ID), (e: ApiError) => e.code === 'INVALID_RESPONSE')
  })
})

describe('update  (PATCH /applications/{id})', () => {
  it('sends only the body it is given, and returns the whole application again', async () => {
    const { api, calls } = setup([ok({ application: { ...FULL, status: 'processing', review_notes: 'Strong referees' } })])
    const a = await api.update(ID, { status: 'processing', review_notes: 'Strong referees', public_message: 'We have started reviewing your application.' })
    const [c] = calls
    assert.equal(c.method, 'PATCH')
    assert.equal(new URL(c.url).pathname, `/api/v1/applications/${ID}`)
    assert.deepEqual(JSON.parse(c.body ?? ''), { status: 'processing', review_notes: 'Strong referees', public_message: 'We have started reviewing your application.' })
    assert.equal(a.status, 'processing')
    assert.equal(a.review_notes, 'Strong referees')
  })

  it('rejecting carries the reason in the same request; null clears a text', async () => {
    const { api, calls } = setup([ok({ application: FULL }), ok({ application: FULL })])
    await api.update(ID, { status: 'rejected', status_reason: 'Not enough experience' })
    assert.deepEqual(JSON.parse(calls[0].body ?? ''), { status: 'rejected', status_reason: 'Not enough experience' })
    await api.update(ID, { public_message: null })
    assert.deepEqual(JSON.parse(calls[1].body ?? ''), { public_message: null })
  })

  it('409 CONFLICT carries the database\'s own sentence', async () => {
    const { api } = setup([fail(409, 'CONFLICT', 'An application cannot move from pending to accepted')])
    await assert.rejects(api.update(ID, { status: 'accepted' }), (e: ApiError) => e.kind === 'conflict' && /cannot move from pending to accepted/.test(e.message))
  })

  it('400 VALIDATION_ERROR gives the fields, 403 says no permission', async () => {
    const invalid = setup([fail(400, 'VALIDATION_ERROR', 'Validation failed', [{ field: 'status_reason', message: 'Required when rejecting' }])])
    await assert.rejects(invalid.api.update(ID, { status: 'rejected' }), (e: ApiError) => fieldErrors(e).status_reason === 'Required when rejecting')
    const denied = setup([fail(403, 'INSUFFICIENT_PERMISSIONS')])
    await assert.rejects(denied.api.update(ID, { review_notes: 'x' }), (e: ApiError) => e.kind === 'forbidden')
  })
})

describe('fileLink  (GET /applications/{id}/files/{fileId}/link)', () => {
  it('asks for the link of that one file and returns only the url and how long it lasts', async () => {
    const url = 'https://abcdefghijklmnopqrst.supabase.co/storage/v1/object/sign/paralegal-applications/x/My_CV.pdf?token=eyJ&download=My+CV.pdf'
    const { api, calls } = setup([ok({ file: { id: FILE_ID }, url, expires_in_seconds: 300 })])
    const link = await api.fileLink(ID, FILE_ID)
    assert.equal(new URL(calls[0].url).pathname, `/api/v1/applications/${ID}/files/${FILE_ID}/link`)
    assert.deepEqual(link, { url, expires_in_seconds: 300 })
  })

  it('refuses a link that is not https, and reports 404 and 503', async () => {
    const insecure = setup([ok({ url: 'http://x.example/f', expires_in_seconds: 300 })])
    await assert.rejects(insecure.api.fileLink(ID, FILE_ID), (e: ApiError) => e.code === 'INVALID_RESPONSE')
    const gone = setup([fail(404, 'NOT_FOUND')])
    await assert.rejects(gone.api.fileLink(ID, FILE_ID), (e: ApiError) => e.kind === 'not_found')
    const down = setup([fail(503, 'EXTERNAL_SERVICE_ERROR')])
    await assert.rejects(down.api.fileLink(ID, FILE_ID), (e: ApiError) => e.kind === 'unavailable')
  })
})

describe('invite  (POST /applications/{id}/invite)', () => {
  const USER = { id: '7a1c2d3e-4f5a-4b6c-8d7e-9f0a1b2c3d4e', email: 'ngozi@example.com', full_name: 'Ngozi Okafor', role: 'paralegal', title: null, status: 'active', permissions: { view_focus_cases: true } }
  const REPLY = { user: USER, email_sent: true, linked: true, focus_area_ids: [AREA.id] }

  it('posts the documented body with the Idempotency-Key it is given and reads the outcome', async () => {
    const { api, calls } = setup([ok(REPLY, 201)])
    const result = await api.invite(ID, { assign_focus_areas: true }, KEY)
    const [c] = calls
    assert.equal(c.method, 'POST')
    assert.equal(new URL(c.url).pathname, `/api/v1/applications/${ID}/invite`)
    assert.deepEqual(JSON.parse(c.body ?? ''), { assign_focus_areas: true })
    assert.equal(header(c, 'Idempotency-Key'), KEY)
    assert.equal(header(c, 'Authorization'), 'Bearer staff-access-token')
    assert.deepEqual(result, {
      user: { id: USER.id, email: USER.email, full_name: 'Ngozi Okafor', role: 'paralegal', title: null, status: 'active' },
      email_sent: true,
      linked: true,
      focus_area_ids: [AREA.id],
    })
  })

  it('assign_focus_areas: false is sent as false (the documented default is true, so it must be explicit)', async () => {
    const { api, calls } = setup([ok({ ...REPLY, focus_area_ids: [] }, 201)])
    const result = await api.invite(ID, { assign_focus_areas: false }, KEY)
    assert.deepEqual(JSON.parse(calls[0].body ?? ''), { assign_focus_areas: false })
    assert.deepEqual(result.focus_area_ids, [])
  })

  it('email_sent: false and linked: false are reported as they are, not as success', async () => {
    const { api } = setup([ok({ ...REPLY, email_sent: false, linked: false }, 201)])
    const result = await api.invite(ID, { assign_focus_areas: false }, KEY)
    assert.equal(result.email_sent, false)
    assert.equal(result.linked, false)
  })

  it('an answer that does not say the email went out is not read as sent', async () => {
    const { api } = setup([ok({ user: USER }, 201)])
    const result = await api.invite(ID, { assign_focus_areas: false }, KEY)
    assert.equal(result.email_sent, false)
    assert.equal(result.linked, false)
  })

  it('a lost answer is retried ONCE with the SAME key: one email, not two', async () => {
    const { api, calls } = setup([{ network: true }, ok(REPLY, 201, { 'Idempotent-Replayed': 'true' })])
    const result = await api.invite(ID, { assign_focus_areas: true }, KEY)
    assert.equal(calls.length, 2)
    assert.equal(header(calls[0], 'Idempotency-Key'), KEY)
    assert.equal(header(calls[1], 'Idempotency-Key'), KEY)
    assert.equal(result.email_sent, true)
  })

  it('409: already invited, not accepted, or the email already has an account (ALREADY_EXISTS): the server\'s sentence', async () => {
    const invited = setup([fail(409, 'CONFLICT', 'This applicant has already been invited.')])
    await assert.rejects(invited.api.invite(ID, { assign_focus_areas: true }, KEY), (e: ApiError) => e.kind === 'conflict' && e.message === 'This applicant has already been invited.')
    const exists = setup([fail(409, 'ALREADY_EXISTS', 'A person with this email already exists')])
    await assert.rejects(exists.api.invite(ID, { assign_focus_areas: true }, KEY), (e: ApiError) => e.code === 'ALREADY_EXISTS' && e.kind === 'conflict')
  })

  it('403 (needs both permissions, and manage_paralegal_focus for the focus areas), 422 and 429', async () => {
    const denied = setup([fail(403, 'INSUFFICIENT_PERMISSIONS')])
    await assert.rejects(denied.api.invite(ID, { assign_focus_areas: true }, KEY), (e: ApiError) => e.kind === 'forbidden')
    const reused = setup([fail(422, 'IDEMPOTENCY_KEY_REUSED')])
    await assert.rejects(reused.api.invite(ID, { assign_focus_areas: true }, KEY), (e: ApiError) => e.kind === 'idempotency_key_reused')
    const limited = setup([fail(429, 'RATE_LIMIT_EXCEEDED', 'Too many requests', undefined, { 'Retry-After': '120' })])
    await assert.rejects(limited.api.invite(ID, { assign_focus_areas: true }, KEY), (e: ApiError) => e.kind === 'rate_limited' && /2 minutes/.test(e.message))
  })

  it('an answer without a user is an INVALID_RESPONSE', async () => {
    const { api } = setup([ok({ email_sent: true }, 201)])
    await assert.rejects(api.invite(ID, { assign_focus_areas: true }, KEY), (e: ApiError) => e.code === 'INVALID_RESPONSE')
  })
})
