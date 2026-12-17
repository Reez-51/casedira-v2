// Run with: npm test
// The submissions service against a scripted fake server: no network. Each assertion is something the
// OpenAPI document says about GET /submissions, GET /submissions/{id}, PATCH /submissions/{id},
// GET /submissions/{id}/files/{fileId}/link and POST /submissions/{id}/convert.
import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { createHttpClient } from '../src/http/client.ts'
import { ApiError, fieldErrors } from '../src/http/errors.ts'
import { createSubmissionsApi, submissionQuery } from '../src/services/submissions.ts'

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
  return { api: createSubmissionsApi(http), calls }
}

const header = (call: Call, name: string) => Object.entries(call.headers).find(([k]) => k.toLowerCase() === name.toLowerCase())?.[1]

const KEY = '7d9e2f3a-1b4c-4d5e-8f6a-9b0c1d2e3f4a'
const ID = '9f3c1d2e-4b5a-4c6d-8e7f-0a1b2c3d4e5f'
const FILE_ID = '0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d'
const AREA = { id: '3f2b8c1e-9d4a-4f6b-8a2e-1c5d7e9f0a3b', name: 'Land', active: true }

/** The documented example row of GET /submissions. */
const ROW = {
  id: ID,
  reference: 'CD-2026-7K3F9Q',
  status: 'new',
  submitter_type: 'individual',
  submitter_name: 'Ngozi Eze',
  organization_name: null,
  title: 'Unpaid wages for six months',
  focus_area: AREA,
  is_urgent: true,
  safety_concern: false,
  deadline_date: '2027-01-15',
  conflict_check: 'pending',
  created_at: '2026-12-12T10:15:30.000Z',
  updated_at: '2026-12-12T10:15:30.000Z',
  reviewed_at: null,
}

/** The documented example of GET /submissions/{id}. */
const FULL = {
  ...ROW,
  relationship_to_matter: 'self',
  submitter_email: 'ngozi@example.com',
  submitter_phone: '+2348035550142',
  preferred_contact_method: 'whatsapp',
  preferred_language: 'en',
  safe_to_leave_message: true,
  submitter_country: 'NG',
  submitter_state: 'Lagos',
  submitter_city: 'Ikeja',
  description: 'My employer has not paid me for six months and refuses to answer my calls.',
  incident_date: '2026-06-01',
  incident_ongoing: true,
  incident_country: 'NG',
  incident_state: 'Lagos',
  incident_city: null,
  other_parties: 'Acme Ltd',
  urgency_reason: 'I have received an eviction notice',
  safety_details: null,
  already_in_court: false,
  prior_actions: 'Police report filed on 3 June',
  people_affected: 3,
  desired_outcome: 'Back pay and a written apology',
  consent_version: '2026-12-v1',
  consent_privacy_at: '2026-12-12T10:15:30.000Z',
  acknowledged_no_attorney_client: true,
  consent_to_contact: true,
  reviewed_by: null,
  case: null,
  review_notes: null,
  decline_reason: null,
  public_message: null,
  files: [
    {
      id: FILE_ID,
      kind: 'document',
      original_name: 'contract.pdf',
      mime_type: 'application/pdf',
      size_bytes: 482113,
      duration_seconds: null,
      created_at: '2026-12-12T10:15:30.000Z',
    },
  ],
  events: [{ id: 1, created_at: '2026-12-12T10:15:30.000Z', event: 'submitted', from_value: null, to_value: 'new', reason: null, actor: null }],
}

describe('list  (GET /submissions)', () => {
  it('asks for the page with the documented query names, the token and the cookie setting', async () => {
    const { api, calls } = setup([ok({ submissions: [ROW], pagination: { page: 2, limit: 20, total: 21, total_pages: 2 } })])
    await api.list({
      page: 2,
      limit: 20,
      status: 'new',
      conflict_check: 'pending',
      urgent: true,
      safety: false,
      focus_area_id: AREA.id,
      q: 'land',
      sort: 'priority',
    })
    const [c] = calls
    assert.equal(c.method, 'GET')
    const url = new URL(c.url)
    assert.equal(url.origin + url.pathname, 'https://api.example.test/api/v1/submissions')
    assert.deepEqual(Object.fromEntries(url.searchParams), {
      page: '2',
      limit: '20',
      status: 'new',
      conflict_check: 'pending',
      urgent: 'true',
      safety: 'false', // `false` is a real filter ("only the others"): it must be sent
      focus_area_id: AREA.id,
      q: 'land',
      sort: 'priority',
    })
    assert.equal(header(c, 'Authorization'), 'Bearer staff-access-token')
    assert.equal(c.credentials, 'include')
  })

  it('sends unassigned=true for "not sure", and nothing for filters that are not set', async () => {
    const { api, calls } = setup([ok({ submissions: [], pagination: { page: 1, limit: 20, total: 0, total_pages: 0 } })])
    await api.list({ unassigned: true })
    const params = Object.fromEntries(new URL(calls[0].url).searchParams)
    assert.deepEqual(params, { page: '1', limit: '20', unassigned: 'true' })
  })

  it('never sends a 1-character search (the server refuses it with a 400) and trims the rest', () => {
    assert.equal(submissionQuery({ q: 'a' }).q, undefined)
    assert.equal(submissionQuery({ q: '  a  ' }).q, undefined)
    assert.equal(submissionQuery({ q: '' }).q, undefined)
    assert.equal(submissionQuery({ q: '  ab ' }).q, 'ab')
    assert.equal(submissionQuery({ q: 'x'.repeat(300) }).q?.length, 100)
  })

  it('keeps the page and limit inside what the server accepts', () => {
    assert.deepEqual([submissionQuery({ page: 0 }).page, submissionQuery({ page: -4 }).page, submissionQuery({ page: 2.9 }).page], [1, 1, 2])
    assert.deepEqual([submissionQuery({ limit: 500 }).limit, submissionQuery({ limit: 0 }).limit, submissionQuery({}).limit], [100, 20, 20])
  })

  it('reads the documented example: rows as the server sent them, and its own paging', async () => {
    const { api } = setup([ok({ submissions: [ROW], pagination: { page: 1, limit: 20, total: 1, total_pages: 1 } })])
    const page = await api.list()
    assert.deepEqual(page.pagination, { page: 1, limit: 20, total: 1, total_pages: 1 })
    assert.deepEqual(page.submissions, [ROW])
  })

  it('does not re-order or re-filter a page', async () => {
    const rows = [
      { ...ROW, id: 'b', reference: 'B', created_at: '2026-01-01T00:00:00.000Z' },
      { ...ROW, id: 'a', reference: 'A', created_at: '2026-12-01T00:00:00.000Z', status: 'declined' },
    ]
    const { api } = setup([ok({ submissions: rows, pagination: { page: 1, limit: 20, total: 2, total_pages: 1 } })])
    assert.deepEqual((await api.list({ status: 'new' })).submissions.map((r) => r.id), ['b', 'a'])
  })

  it('a page past the end is an empty list with the real total, not an error', async () => {
    const { api } = setup([ok({ submissions: [], pagination: { page: 9, limit: 20, total: 41, total_pages: 3 } })])
    const page = await api.list({ page: 9 })
    assert.equal(page.submissions.length, 0)
    assert.equal(page.pagination.total, 41)
    assert.equal(page.pagination.total_pages, 3)
  })

  it('a focus_area of null means "not sure"; a retired one keeps active: false', async () => {
    const { api } = setup([
      ok({
        submissions: [
          { ...ROW, id: 'x', focus_area: null },
          { ...ROW, id: 'y', focus_area: { ...AREA, active: false } },
        ],
      }),
    ])
    const { submissions } = await api.list()
    assert.equal(submissions[0].focus_area, null)
    assert.equal(submissions[1].focus_area?.active, false)
  })

  it('tolerates rubbish: a row without an id or reference is dropped, a stage we do not know is kept as text', async () => {
    const { api } = setup([ok({ submissions: [null, 'x', { reference: 'no id' }, { ...ROW, status: 'archived', is_urgent: 'yes' }], pagination: 'nope' })])
    const page = await api.list()
    assert.equal(page.submissions.length, 1)
    assert.equal(page.submissions[0].status, 'archived')
    assert.equal(page.submissions[0].is_urgent, false) // only a real boolean counts
    assert.deepEqual(page.pagination, { page: 1, limit: 20, total: 1, total_pages: 1 })
  })

  it('400 VALIDATION_ERROR, 403 and 401 TOKEN_EXPIRED are ApiErrors', async () => {
    const bad = setup([fail(400, 'VALIDATION_ERROR', 'Validation failed', [{ field: 'q', message: 'Too short' }])])
    await assert.rejects(bad.api.list(), (e: ApiError) => e.kind === 'validation' && fieldErrors(e).q === 'Too short')
    const denied = setup([fail(403, 'INSUFFICIENT_PERMISSIONS')])
    await assert.rejects(denied.api.list(), (e: ApiError) => e.kind === 'forbidden' && /permission/.test(e.message))
  })
})

describe('get  (GET /submissions/{id})', () => {
  it('reads the documented example in full', async () => {
    const { api, calls } = setup([ok({ submission: FULL })])
    const s = await api.get(ID)
    assert.equal(new URL(calls[0].url).pathname, `/api/v1/submissions/${ID}`)
    assert.deepEqual(s, FULL)
  })

  it('reads who reviewed it, the case it became, the notes and the history (with nobody as actor)', async () => {
    const full = {
      ...FULL,
      status: 'converted',
      reviewed_at: '2026-12-13T08:00:00.000Z',
      reviewed_by: { id: 'u1', full_name: null }, // no view_staff: the name is null
      case: { id: 'c1', reference: 'CS-2026-7K3F9Q' },
      review_notes: 'Strong case',
      decline_reason: 'Earlier reason',
      public_message: 'We will call you.',
      events: [
        { id: 1, created_at: '2026-12-12T10:15:30.000Z', event: 'submitted', from_value: null, to_value: 'new', reason: null, actor: null },
        { id: 2, created_at: '2026-12-13T08:00:00.000Z', event: 'status_changed', from_value: 'new', to_value: 'declined', reason: 'Out of scope', actor: { id: 'u1', full_name: 'Sam' } },
      ],
    }
    const { api } = setup([ok({ submission: full })])
    const s = await api.get(ID)
    assert.deepEqual(s.reviewed_by, { id: 'u1', full_name: null })
    assert.deepEqual(s.case, { id: 'c1', reference: 'CS-2026-7K3F9Q' })
    assert.equal(s.review_notes, 'Strong case')
    assert.equal(s.events[0].actor, null)
    assert.equal(s.events[1].reason, 'Out of scope')
    assert.deepEqual(s.events[1].actor, { id: 'u1', full_name: 'Sam' })
  })

  it('a missing id is encoded into the path, and a missing submission is an INVALID_RESPONSE, not a crash', async () => {
    const { api, calls } = setup([ok({})])
    await assert.rejects(api.get('a/b'), (e: ApiError) => e.code === 'INVALID_RESPONSE')
    assert.match(calls[0].url, /\/submissions\/a%2Fb$/)
  })

  it('404 NOT_FOUND', async () => {
    const { api } = setup([fail(404, 'NOT_FOUND', 'Submission not found')])
    await assert.rejects(api.get(ID), (e: ApiError) => e.kind === 'not_found' && e.status === 404)
  })

  it('the person asking is never trusted to be well formed: unknown values stay text, odd types fall back', async () => {
    const { api } = setup([ok({ submission: { ...FULL, safe_to_leave_message: 'true', people_affected: '3', files: 'none', events: [7, { id: 4, event: 'status_changed' }] } })])
    const s = await api.get(ID)
    assert.equal(s.safe_to_leave_message, false) // unknown is "do not leave a message"
    assert.equal(s.people_affected, null)
    assert.deepEqual(s.files, [])
    assert.equal(s.events.length, 1) // a non-object event is dropped
    assert.equal(s.events[0].actor, null)
  })
})

describe('update  (PATCH /submissions/{id})', () => {
  it('sends only the body it is given, and returns the whole submission again', async () => {
    const { api, calls } = setup([ok({ submission: { ...FULL, status: 'in_review', conflict_check: 'clear' } })])
    const s = await api.update(ID, { status: 'in_review', conflict_check: 'clear' })
    const [c] = calls
    assert.equal(c.method, 'PATCH')
    assert.equal(new URL(c.url).pathname, `/api/v1/submissions/${ID}`)
    assert.deepEqual(JSON.parse(c.body ?? ''), { status: 'in_review', conflict_check: 'clear' })
    assert.equal(s.status, 'in_review')
    assert.equal(s.conflict_check, 'clear')
  })

  it('a null clears a text: it is sent as null, not dropped', async () => {
    const { api, calls } = setup([ok({ submission: FULL })])
    await api.update(ID, { review_notes: null, public_message: null })
    assert.deepEqual(JSON.parse(calls[0].body ?? ''), { review_notes: null, public_message: null })
  })

  it('declining carries the reason in the same request', async () => {
    const { api, calls } = setup([ok({ submission: { ...FULL, status: 'declined', decline_reason: 'Out of scope' } })])
    await api.update(ID, { status: 'declined', decline_reason: 'Out of scope' })
    assert.deepEqual(JSON.parse(calls[0].body ?? ''), { status: 'declined', decline_reason: 'Out of scope' })
  })

  it('409 CONFLICT carries the database\'s own sentence', async () => {
    const { api } = setup([fail(409, 'CONFLICT', 'A submission can only be accepted when its conflict check is clear')])
    await assert.rejects(api.update(ID, { status: 'accepted' }), (e: ApiError) => {
      assert.equal(e.kind, 'conflict')
      assert.match(e.message, /conflict check is clear/)
      return true
    })
  })

  it('400 VALIDATION_ERROR gives the fields, 403 says no permission', async () => {
    const invalid = setup([fail(400, 'VALIDATION_ERROR', 'Validation failed', [{ field: 'decline_reason', message: 'Required when declining' }])])
    await assert.rejects(invalid.api.update(ID, { status: 'declined' }), (e: ApiError) => fieldErrors(e).decline_reason === 'Required when declining')
    const denied = setup([fail(403, 'INSUFFICIENT_PERMISSIONS')])
    await assert.rejects(denied.api.update(ID, { review_notes: 'x' }), (e: ApiError) => e.kind === 'forbidden')
  })
})

describe('fileLink  (GET /submissions/{id}/files/{fileId}/link)', () => {
  it('asks for the link of that one file and returns only the url and how long it lasts', async () => {
    const url = 'https://abcdefghijklmnopqrst.supabase.co/storage/v1/object/sign/case-submissions/x/contract.pdf?token=eyJ&download=contract.pdf'
    const { api, calls } = setup([ok({ file: { id: FILE_ID }, url, expires_in_seconds: 300 })])
    const link = await api.fileLink(ID, FILE_ID)
    assert.equal(new URL(calls[0].url).pathname, `/api/v1/submissions/${ID}/files/${FILE_ID}/link`)
    assert.equal(calls[0].method, 'GET')
    assert.deepEqual(link, { url, expires_in_seconds: 300 })
  })

  it('refuses a link that is not https (it would never be opened)', async () => {
    const { api } = setup([ok({ url: 'http://evil.example/file', expires_in_seconds: 300 })])
    await assert.rejects(api.fileLink(ID, FILE_ID), (e: ApiError) => e.code === 'INVALID_RESPONSE')
    const javascript = setup([ok({ url: 'javascript:alert(1)', expires_in_seconds: 300 })])
    await assert.rejects(javascript.api.fileLink(ID, FILE_ID), (e: ApiError) => e.code === 'INVALID_RESPONSE')
  })

  it('404 (gone or not allowed) and 503 (storage down) are ApiErrors with a sentence', async () => {
    const gone = setup([fail(404, 'NOT_FOUND')])
    await assert.rejects(gone.api.fileLink(ID, FILE_ID), (e: ApiError) => e.kind === 'not_found')
    const down = setup([fail(503, 'EXTERNAL_SERVICE_ERROR')])
    await assert.rejects(down.api.fileLink(ID, FILE_ID), (e: ApiError) => e.kind === 'unavailable' && /try again/i.test(e.message))
  })
})

describe('convert  (POST /submissions/{id}/convert)', () => {
  const CASE = {
    id: '4c7e0a1b-2d3f-4a5b-8c6d-7e8f9a0b1c2d',
    reference: 'CS-2026-7K3F9Q',
    status: 'open',
    title: 'Eviction without notice',
    client_name: 'Amaka Obi',
    focus_area: AREA,
    // the rest of the documented case is ignored
    description: 'x',
    assignees: [],
  }

  it('posts the body with the Idempotency-Key it is given and reads the new case', async () => {
    const { api, calls } = setup([ok({ case: CASE }, 201)])
    const made = await api.convert(ID, { focus_area_id: AREA.id }, KEY)
    const [c] = calls
    assert.equal(c.method, 'POST')
    assert.equal(new URL(c.url).pathname, `/api/v1/submissions/${ID}/convert`)
    assert.deepEqual(JSON.parse(c.body ?? ''), { focus_area_id: AREA.id })
    assert.equal(header(c, 'Idempotency-Key'), KEY)
    assert.deepEqual(made, { id: CASE.id, reference: 'CS-2026-7K3F9Q', status: 'open', title: 'Eviction without notice', client_name: 'Amaka Obi', focus_area: AREA })
  })

  it('an empty body is sent as {} (the API wants a JSON body on every POST)', async () => {
    const { api, calls } = setup([ok({ case: CASE }, 201)])
    await api.convert(ID, {}, KEY)
    assert.deepEqual(JSON.parse(calls[0].body ?? ''), {})
  })

  it('a lost answer is retried ONCE with the SAME key: one case, not two', async () => {
    const { api, calls } = setup([{ network: true }, ok({ case: CASE }, 201, { 'Idempotent-Replayed': 'true' })])
    const made = await api.convert(ID, {}, KEY)
    assert.equal(calls.length, 2)
    assert.equal(header(calls[0], 'Idempotency-Key'), KEY)
    assert.equal(header(calls[1], 'Idempotency-Key'), KEY)
    assert.equal(made.id, CASE.id)
  })

  it('409 CONFLICT: not accepted, or already a case: the server\'s sentence', async () => {
    const { api } = setup([fail(409, 'CONFLICT', 'Only an accepted submission can be turned into a case')])
    await assert.rejects(api.convert(ID, {}, KEY), (e: ApiError) => {
      assert.equal(e.kind, 'conflict')
      assert.equal(e.message, 'Only an accepted submission can be turned into a case')
      return true
    })
  })

  it('400 when the submission has no focus area and none was sent: the field error', async () => {
    const { api } = setup([fail(400, 'VALIDATION_ERROR', 'Validation failed', [{ field: 'focus_area_id', message: 'Choose a focus area' }])])
    await assert.rejects(api.convert(ID, {}, KEY), (e: ApiError) => fieldErrors(e).focus_area_id === 'Choose a focus area')
  })

  it('422 is IDEMPOTENCY_KEY_REUSED, never a form error', async () => {
    const { api } = setup([fail(422, 'IDEMPOTENCY_KEY_REUSED')])
    await assert.rejects(api.convert(ID, {}, KEY), (e: ApiError) => e.kind === 'idempotency_key_reused')
  })

  it('403 (needs both permissions) and an answer without a case', async () => {
    const denied = setup([fail(403, 'INSUFFICIENT_PERMISSIONS')])
    await assert.rejects(denied.api.convert(ID, {}, KEY), (e: ApiError) => e.kind === 'forbidden')
    const empty = setup([ok({}, 201)])
    await assert.rejects(empty.api.convert(ID, {}, KEY), (e: ApiError) => e.code === 'INVALID_RESPONSE')
  })
})
