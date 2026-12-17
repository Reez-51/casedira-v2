// Run with: npm test
// The case service against a scripted fake server: no network. Each assertion is something the OpenAPI
// document says about POST /cases, GET and PATCH /cases/{id}, PUT /cases/{id}/assignments,
// GET /cases/{id}/timeline, GET and POST /cases/{id}/notes and GET /staff. Also the history sentences.
import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { createHttpClient } from '../src/http/client.ts'
import { ApiError, fieldErrors } from '../src/http/errors.ts'
import { createCasesApi, parseCase, parsePageInfo } from '../src/services/cases.ts'
import type { CaseEvent } from '../src/services/cases.ts'
import { countryName, placeText } from '../src/pages/cases/caseCountry.ts'
import { describeEvent, personLabel } from '../src/pages/cases/caseEvents.ts'
import { justOpenedFrom, NEW_CASE_STATE } from '../src/pages/cases/caseNavState.ts'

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
    })
    const reply = script.shift() ?? fallback
    if (reply.network) throw new TypeError('fetch failed')
    return new Response(reply.json === undefined ? null : JSON.stringify(reply.json), { status: reply.status ?? 200, headers: reply.headers })
  }
  const http = createHttpClient({ baseUrl: 'https://api.example.test/api/v1', fetch, sleep: async () => {} })
  http.setToken('staff-access-token')
  return { api: createCasesApi(http), calls }
}

const header = (call: Call, name: string) => Object.entries(call.headers).find(([k]) => k.toLowerCase() === name.toLowerCase())?.[1]

const CASE_ID = '3f2b8c1e-9d4a-4f6b-8a2e-1c5d7e9f0a3b'
const OTHER_ID = '7a1c2d3e-4f5a-4b6c-8d7e-9f0a1b2c3d4e'
const KEY = '7d9e2f3a-1b4c-4d5e-8f6a-9b0c1d2e3f4a'
const BASE = 'https://api.example.test/api/v1'

/** A case as `GET /cases/{id}` documents it: every required field present. */
function rawCase(over: Record<string, unknown> = {}) {
  return {
    id: CASE_ID,
    reference: 'CS-2026-7K3F9Q',
    status: 'open',
    outcome: null,
    title: 'Evicted without notice',
    client_name: 'Amina Yusuf',
    organization_name: null,
    focus_area: { id: '11111111-1111-4111-8111-111111111111', name: 'Land and housing', active: true },
    is_urgent: true,
    safety_concern: false,
    deadline_date: '2026-12-20',
    lead: { id: OTHER_ID, full_name: 'Ngozi Eze' },
    assignees: [
      { id: OTHER_ID, full_name: 'Ngozi Eze', role: 'lead' },
      { id: '22222222-2222-4222-8222-222222222222', full_name: null, role: 'support' },
    ],
    created_at: '2026-12-01T09:00:00.000Z',
    updated_at: '2026-12-02T09:00:00.000Z',
    closed_at: null,
    closing_notes: null,
    closed_by: null,
    description: 'The landlord changed the locks while the family was away.',
    client_type: 'individual',
    client_email: 'amina@example.org',
    client_phone: '+2348035550142',
    preferred_contact_method: 'whatsapp',
    preferred_language: 'en',
    safe_to_leave_message: false,
    client_country: 'NG',
    client_state: 'Lagos',
    client_city: null,
    incident_date: '2026-11-28',
    incident_ongoing: true,
    incident_country: 'NG',
    incident_state: 'Lagos',
    incident_city: 'Ikeja',
    other_parties: 'The landlord',
    urgency_reason: 'Children are sleeping outside',
    safety_details: 'The landlord threatened them',
    already_in_court: false,
    prior_actions: 'A police report was filed',
    people_affected: 5,
    desired_outcome: 'To go home',
    source_submission: { id: '33333333-3333-4333-8333-333333333333', reference: null },
    created_by: { id: OTHER_ID, full_name: 'Ngozi Eze' },
    parties: [{ id: 'p1' }, { id: 'p2' }],
    events: [
      {
        id: 1,
        created_at: '2026-12-01T09:00:00.000Z',
        event: 'created',
        from_value: null,
        to_value: null,
        reason: null,
        detail: null,
        actor: { id: OTHER_ID, full_name: 'Ngozi Eze' },
        profile: null,
      },
    ],
    ...over,
  }
}

const RAW_NOTE = {
  id: '44444444-4444-4444-8444-444444444444',
  kind: 'client_contact',
  body: 'Called the client.\nShe is safe.',
  occurred_at: '2026-12-10T10:00:00.000Z',
  created_at: '2026-12-10T10:05:00.000Z',
  author: { id: OTHER_ID, full_name: 'Ngozi Eze' },
}
const RAW_EVENT = {
  id: 7,
  created_at: '2026-12-11T10:00:00.000Z',
  event: 'status_changed',
  from_value: 'open',
  to_value: 'closed',
  reason: 'resolved',
  detail: null,
  actor: { id: OTHER_ID, full_name: 'Ngozi Eze' },
  profile: null,
}
const PAGINATION = { page: 1, limit: 20, total: 1, total_pages: 1 }

describe('get  (GET /cases/{id})', () => {
  it('asks for the case with the signed-in token and reads every documented field', async () => {
    const { api, calls } = setup([ok({ case: rawCase() })])
    const c = await api.get(CASE_ID)

    assert.equal(calls[0].url, `${BASE}/cases/${CASE_ID}`)
    assert.equal(calls[0].method, 'GET')
    assert.equal(header(calls[0], 'Authorization'), 'Bearer staff-access-token')

    assert.equal(c.id, CASE_ID)
    assert.equal(c.reference, 'CS-2026-7K3F9Q')
    assert.equal(c.status, 'open')
    assert.equal(c.outcome, null)
    assert.equal(c.title, 'Evicted without notice')
    assert.equal(c.focus_area?.name, 'Land and housing')
    assert.equal(c.focus_area?.active, true)
    assert.equal(c.is_urgent, true)
    assert.equal(c.safety_concern, false)
    assert.equal(c.deadline_date, '2026-12-20')
    assert.deepEqual(c.lead, { id: OTHER_ID, full_name: 'Ngozi Eze' })
    assert.equal(c.client_phone, '+2348035550142')
    assert.equal(c.safe_to_leave_message, false)
    assert.equal(c.incident_city, 'Ikeja')
    assert.equal(c.people_affected, 5)
    assert.equal(c.safety_details, 'The landlord threatened them')
    assert.deepEqual(c.source_submission, { id: '33333333-3333-4333-8333-333333333333', reference: null })
    assert.equal(c.party_count, 2)
    assert.equal(c.events.length, 1)
    assert.equal(c.events[0].event, 'created')
  })

  it('keeps the lead first and a hidden name as null (the person may not see staff profiles)', async () => {
    const { api } = setup([ok({ case: rawCase() })])
    const c = await api.get(CASE_ID)
    assert.deepEqual(
      c.assignees.map((a) => [a.role, a.full_name]),
      [
        ['lead', 'Ngozi Eze'],
        ['support', null],
      ],
    )
  })

  it('encodes the id it is given into the path', async () => {
    const { api, calls } = setup([ok({ case: rawCase() })])
    await api.get('a b/c')
    assert.equal(calls[0].url, `${BASE}/cases/a%20b%2Fc`)
  })

  it('a case the person may not see is a 404 (kind not_found), not an empty case', async () => {
    const { api } = setup([fail(404, 'NOT_FOUND', 'Case not found')])
    await assert.rejects(api.get(CASE_ID), (e: ApiError) => {
      assert.equal(e.kind, 'not_found')
      assert.equal(e.status, 404)
      return true
    })
  })

  it('tolerates missing and null fields, and an enum value it has not heard of', async () => {
    const { api } = setup([
      ok({
        case: {
          id: CASE_ID,
          title: 'Only the basics',
          status: 'archived',
          assignees: null,
          events: [{ id: 'not-a-number' }, { id: 2, event: 'a_new_kind_of_event', created_at: '2026-12-01T00:00:00Z' }],
          focus_area: 'nonsense',
          lead: 7,
          people_affected: '5',
          is_urgent: 'yes',
        },
      }),
    ])
    const c = await api.get(CASE_ID)
    assert.equal(c.status, 'archived') // shown as it is, not hidden or guessed
    assert.deepEqual(c.assignees, [])
    assert.equal(c.focus_area, null)
    assert.equal(c.lead, null)
    assert.equal(c.people_affected, null) // a string is not a number
    assert.equal(c.is_urgent, false) // only `true` counts
    assert.equal(c.description, '')
    assert.deepEqual(
      c.events.map((e) => e.event),
      ['a_new_kind_of_event'], // the malformed event is dropped, the unknown type is kept
    )
  })

  it('an answer that is not a case is "the answer could not be read", not a blank page', async () => {
    for (const answer of [{}, { case: null }, { case: { title: 'no id' } }, 'text']) {
      const { api } = setup([ok(answer)])
      await assert.rejects(api.get(CASE_ID), (e: ApiError) => {
        assert.equal(e.code, 'INVALID_RESPONSE')
        return true
      })
    }
  })

  it('marks a retired focus area', () => {
    const c = parseCase(rawCase({ focus_area: { id: 'x', name: 'Old area', active: false } }))
    assert.equal(c?.focus_area?.active, false)
  })
})

describe('create  (POST /cases)', () => {
  const body = {
    title: 'Evicted without notice',
    description: 'The landlord changed the locks while the family was away.',
    focus_area_id: '11111111-1111-4111-8111-111111111111',
    client_type: 'individual',
    client_name: 'Amina Yusuf',
    client_country: 'NG',
    client_state: 'Lagos',
    incident_country: 'NG',
    incident_state: 'Lagos',
    preferred_contact_method: 'phone_call',
    preferred_language: 'en',
    safe_to_leave_message: false,
    incident_ongoing: false,
    is_urgent: false,
    safety_concern: false,
    already_in_court: false,
    client_phone: '+234 803 555 0142',
  }

  it('sends the body and the Idempotency-Key it is given, and returns the new case', async () => {
    const { api, calls } = setup([ok({ case: rawCase() }, 201)])
    const c = await api.create(body, KEY)

    assert.equal(calls[0].url, `${BASE}/cases`)
    assert.equal(calls[0].method, 'POST')
    assert.deepEqual(JSON.parse(calls[0].body ?? ''), body)
    assert.equal(header(calls[0], 'Idempotency-Key'), KEY)
    assert.equal(header(calls[0], 'Content-Type'), 'application/json')
    assert.equal(c.id, CASE_ID)
  })

  it('a lost answer is retried ONCE with the SAME key: one case, not two', async () => {
    const { api, calls } = setup([{ network: true }, ok({ case: rawCase() }, 201, { 'Idempotent-Replayed': 'true' })])
    const c = await api.create(body, KEY)
    assert.equal(calls.length, 2)
    assert.equal(header(calls[0], 'Idempotency-Key'), KEY)
    assert.equal(header(calls[1], 'Idempotency-Key'), KEY)
    assert.equal(c.id, CASE_ID)
  })

  it('400 VALIDATION_ERROR gives the server\'s details per field (and 422 is never a field error)', async () => {
    const { api } = setup([
      fail(400, 'VALIDATION_ERROR', 'Validation failed', [
        { field: 'focus_area_id', message: 'That focus area is retired' },
        { field: 'client_email', message: 'Invalid email' },
      ]),
    ])
    await assert.rejects(api.create(body, KEY), (e: ApiError) => {
      assert.deepEqual(fieldErrors(e), { focus_area_id: 'That focus area is retired', client_email: 'Invalid email' })
      return true
    })

    const reused = setup([fail(422, 'IDEMPOTENCY_KEY_REUSED')])
    await assert.rejects(reused.api.create(body, KEY), (e: ApiError) => {
      assert.equal(e.kind, 'idempotency_key_reused')
      assert.deepEqual(fieldErrors(e), {})
      return true
    })
  })

  it('403 is "not allowed" (create_cases + view_all_cases)', async () => {
    const { api } = setup([fail(403, 'INSUFFICIENT_PERMISSIONS')])
    await assert.rejects(api.create(body, KEY), (e: ApiError) => {
      assert.equal(e.kind, 'forbidden')
      return true
    })
  })
})

describe('update  (PATCH /cases/{id})', () => {
  it('sends only the body it is given, with no Idempotency-Key (PATCH does not document one)', async () => {
    const { api, calls } = setup([ok({ case: rawCase({ title: 'A new title' }) })])
    const c = await api.update(CASE_ID, { title: 'A new title', client_city: null })

    assert.equal(calls[0].url, `${BASE}/cases/${CASE_ID}`)
    assert.equal(calls[0].method, 'PATCH')
    assert.deepEqual(JSON.parse(calls[0].body ?? ''), { title: 'A new title', client_city: null })
    assert.equal(header(calls[0], 'Idempotency-Key'), undefined)
    assert.equal(c.title, 'A new title')
  })

  it('a stage change carries the outcome in the same request', async () => {
    const { api, calls } = setup([ok({ case: rawCase({ status: 'closed', outcome: 'resolved' }) })])
    const c = await api.update(CASE_ID, { status: 'closed', outcome: 'resolved', closing_notes: 'Back home.' })
    assert.deepEqual(JSON.parse(calls[0].body ?? ''), { status: 'closed', outcome: 'resolved', closing_notes: 'Back home.' })
    assert.equal(c.status, 'closed')
    assert.equal(c.outcome, 'resolved')
  })

  it('409 keeps the database\'s own explanation, and 404 means hidden or not yours to edit', async () => {
    const conflict = setup([fail(409, 'CONFLICT', 'A closed case can only be reopened')])
    await assert.rejects(conflict.api.update(CASE_ID, { status: 'on_hold' }), (e: ApiError) => {
      assert.equal(e.kind, 'conflict')
      assert.equal(e.message, 'A closed case can only be reopened')
      return true
    })
    const missing = setup([fail(404, 'NOT_FOUND')])
    await assert.rejects(missing.api.update(CASE_ID, { title: 'x' }), (e: ApiError) => e.kind === 'not_found')
  })
})

describe('assign  (PUT /cases/{id}/assignments)', () => {
  it('replaces the whole set: both keys are always sent', async () => {
    const { api, calls } = setup([ok({ case: rawCase() })])
    await api.assign(CASE_ID, { lead_id: null, support_ids: [] })

    assert.equal(calls[0].url, `${BASE}/cases/${CASE_ID}/assignments`)
    assert.equal(calls[0].method, 'PUT')
    assert.deepEqual(JSON.parse(calls[0].body ?? ''), { lead_id: null, support_ids: [] })
    assert.equal(header(calls[0], 'Idempotency-Key'), undefined)
  })

  it('returns the whole case again (the new lead follows the assignment)', async () => {
    const { api } = setup([ok({ case: rawCase({ lead: null, assignees: [] }) })])
    const c = await api.assign(CASE_ID, { lead_id: null, support_ids: [] })
    assert.equal(c.lead, null)
    assert.deepEqual(c.assignees, [])
  })

  it('400 for someone who is not an active paralegal shows the server\'s field message', async () => {
    const { api } = setup([fail(400, 'VALIDATION_ERROR', 'Validation failed', [{ field: 'support_ids.0', message: 'Not an active paralegal' }])])
    await assert.rejects(api.assign(CASE_ID, { lead_id: null, support_ids: [OTHER_ID] }), (e: ApiError) => {
      assert.deepEqual(fieldErrors(e), { 'support_ids.0': 'Not an active paralegal' })
      return true
    })
  })
})

describe('listNotes  (GET /cases/{id}/notes)', () => {
  it('asks for a page, with the kind only when there is one', async () => {
    const { api, calls } = setup([ok({ notes: [RAW_NOTE], pagination: PAGINATION }), ok({ notes: [], pagination: PAGINATION })])
    const page = await api.listNotes(CASE_ID, { page: 2, limit: 20, kind: 'court' })
    await api.listNotes(CASE_ID, { page: 1, limit: 20 })

    assert.equal(calls[0].url, `${BASE}/cases/${CASE_ID}/notes?page=2&limit=20&kind=court`)
    assert.equal(calls[1].url, `${BASE}/cases/${CASE_ID}/notes?page=1&limit=20`)
    assert.equal(page.notes.length, 1)
    assert.deepEqual(page.notes[0], {
      id: RAW_NOTE.id,
      kind: 'client_contact',
      body: 'Called the client.\nShe is safe.',
      occurred_at: RAW_NOTE.occurred_at,
      created_at: RAW_NOTE.created_at,
      author: { id: OTHER_ID, full_name: 'Ngozi Eze' },
    })
    assert.deepEqual(page.pagination, PAGINATION)
  })

  it('keeps the text exactly as written (line breaks included) and drops only what is not a note', async () => {
    const { api } = setup([ok({ notes: [RAW_NOTE, { id: 5 }, null, 'x', { ...RAW_NOTE, id: 'b', author: null }], pagination: PAGINATION })])
    const page = await api.listNotes(CASE_ID, { page: 1, limit: 20 })
    assert.equal(page.notes.length, 2)
    assert.equal(page.notes[0].body, 'Called the client.\nShe is safe.')
    assert.equal(page.notes[1].author, null)
  })

  it('a page past the end is a 200 with an empty list and the real total', async () => {
    const { api } = setup([ok({ notes: [], pagination: { page: 9, limit: 20, total: 45, total_pages: 3 } })])
    const page = await api.listNotes(CASE_ID, { page: 9, limit: 20 })
    assert.deepEqual(page.notes, [])
    assert.equal(page.pagination.total_pages, 3)
  })

  it('an answer without a list of notes is an error, not "no notes" (these are legal records)', async () => {
    const { api } = setup([ok({ pagination: PAGINATION })])
    await assert.rejects(api.listNotes(CASE_ID, { page: 1, limit: 20 }), (e: ApiError) => e.code === 'INVALID_RESPONSE')
  })

  it('a case the person may not see is a 404', async () => {
    const { api } = setup([fail(404, 'NOT_FOUND')])
    await assert.rejects(api.listNotes(CASE_ID, { page: 1, limit: 20 }), (e: ApiError) => e.kind === 'not_found')
  })
})

describe('addNote  (POST /cases/{id}/notes)', () => {
  it('posts the note with the key, and returns the note as saved (author and times from the server)', async () => {
    const { api, calls } = setup([ok({ note: RAW_NOTE }, 201)])
    const note = await api.addNote(CASE_ID, { kind: 'client_contact', body: 'Called the client.\nShe is safe.' }, KEY)

    assert.equal(calls[0].url, `${BASE}/cases/${CASE_ID}/notes`)
    assert.equal(calls[0].method, 'POST')
    assert.deepEqual(JSON.parse(calls[0].body ?? ''), { kind: 'client_contact', body: 'Called the client.\nShe is safe.' })
    assert.equal(header(calls[0], 'Idempotency-Key'), KEY)
    assert.equal(note.id, RAW_NOTE.id)
    assert.equal(note.author?.full_name, 'Ngozi Eze')
  })

  it('sends occurred_at when the person said when it happened', async () => {
    const { api, calls } = setup([ok({ note: RAW_NOTE }, 201)])
    await api.addNote(CASE_ID, { kind: 'court', body: 'Hearing', occurred_at: '2026-12-09T08:00:00.000Z' }, KEY)
    assert.equal(JSON.parse(calls[0].body ?? '').occurred_at, '2026-12-09T08:00:00.000Z')
  })

  it('a lost answer is retried once with the same key: the note is added once', async () => {
    const { api, calls } = setup([{ network: true }, ok({ note: RAW_NOTE }, 201, { 'Idempotent-Replayed': 'true' })])
    await api.addNote(CASE_ID, { kind: 'note', body: 'x' }, KEY)
    assert.equal(calls.length, 2)
    assert.equal(header(calls[1], 'Idempotency-Key'), KEY)
  })

  it('403 (not assigned) and 400 (field message) reach the caller as they are', async () => {
    const denied = setup([fail(403, 'INSUFFICIENT_PERMISSIONS')])
    await assert.rejects(denied.api.addNote(CASE_ID, { kind: 'note', body: 'x' }, KEY), (e: ApiError) => e.kind === 'forbidden')

    const bad = setup([fail(400, 'VALIDATION_ERROR', 'Validation failed', [{ field: 'occurred_at', message: 'Too far ahead' }])])
    await assert.rejects(bad.api.addNote(CASE_ID, { kind: 'note', body: 'x' }, KEY), (e: ApiError) => {
      assert.deepEqual(fieldErrors(e), { occurred_at: 'Too far ahead' })
      return true
    })
  })

  it('has no way to edit or delete a note: the API allows neither', () => {
    const { api } = setup([])
    assert.ok(!Object.keys(api).some((name) => /delete|remove|editNote|updateNote/i.test(name)))
  })
})

describe('timeline  (GET /cases/{id}/timeline)', () => {
  it('reads notes and events, keeps the order the server sent, and says when it is truncated', async () => {
    const { api, calls } = setup([
      ok({
        items: [
          { type: 'event', at: '2026-12-11T10:00:00.000Z', event: RAW_EVENT },
          { type: 'note', at: '2026-12-10T10:00:00.000Z', note: RAW_NOTE },
          { type: 'something_new', at: '2026-12-09T10:00:00.000Z' },
          { type: 'note', at: '2026-12-08T10:00:00.000Z', note: { id: 1 } },
        ],
        truncated: true,
        pagination: { page: 1, limit: 30, total: 2, total_pages: 1 },
      }),
    ])
    const page = await api.timeline(CASE_ID, { page: 1, limit: 30 })

    assert.equal(calls[0].url, `${BASE}/cases/${CASE_ID}/timeline?page=1&limit=30`)
    assert.deepEqual(
      page.items.map((i) => i.type),
      ['event', 'note'], // an unknown type and a malformed note are skipped, never guessed at
    )
    assert.equal(page.truncated, true)
    assert.equal(page.pagination.total, 2)
    const first = page.items[0]
    assert.ok(first.type === 'event' && first.event.reason === 'resolved')
  })

  it('truncated is only true when the server says true', async () => {
    const { api } = setup([ok({ items: [], truncated: 'yes', pagination: PAGINATION })])
    assert.equal((await api.timeline(CASE_ID, { page: 1, limit: 30 })).truncated, false)
  })

  it('an answer without items is an error', async () => {
    const { api } = setup([ok({ truncated: false })])
    await assert.rejects(api.timeline(CASE_ID, { page: 1, limit: 30 }), (e: ApiError) => e.code === 'INVALID_RESPONSE')
  })
})

describe('assignablePeople  (GET /staff, needs view_staff)', () => {
  const row = (id: string, name: string, over: Record<string, unknown> = {}) => ({
    id,
    email: `${name.toLowerCase().replace(' ', '.')}@firm.org`,
    full_name: name,
    role: 'paralegal',
    status: 'active',
    ...over,
  })

  it('lists active paralegals, page by page', async () => {
    const { api, calls } = setup([
      ok({ staff: [row(OTHER_ID, 'Ngozi Eze')], pagination: { page: 1, limit: 100, total: 2, total_pages: 2 } }),
      ok({ staff: [row('22222222-2222-4222-8222-222222222222', 'Tunde Bello')], pagination: { page: 2, limit: 100, total: 2, total_pages: 2 } }),
    ])
    const { people, truncated } = await api.assignablePeople()

    assert.equal(calls.length, 2)
    assert.equal(calls[0].url, `${BASE}/staff?role=paralegal&status=active&limit=100&page=1`)
    assert.equal(calls[1].url, `${BASE}/staff?role=paralegal&status=active&limit=100&page=2`)
    assert.deepEqual(
      people.map((p) => p.full_name),
      ['Ngozi Eze', 'Tunde Bello'],
    )
    assert.equal(truncated, false)
  })

  it('does not offer a row that is not an active paralegal, whatever the filter said', async () => {
    const { api } = setup([
      ok({
        staff: [
          row(OTHER_ID, 'Ngozi Eze'),
          row('22222222-2222-4222-8222-222222222222', 'A Supervisor', { role: 'supervisor' }),
          row('33333333-3333-4333-8333-333333333333', 'Gone Away', { status: 'suspended' }),
          { id: 'x' },
        ],
        pagination: { page: 1, limit: 100, total: 4, total_pages: 1 },
      }),
    ])
    assert.deepEqual((await api.assignablePeople()).people.map((p) => p.full_name), ['Ngozi Eze'])
  })

  it('without view_staff the server says 403 and the caller can fall back to the people already on the case', async () => {
    const { api } = setup([fail(403, 'INSUFFICIENT_PERMISSIONS')])
    await assert.rejects(api.assignablePeople(), (e: ApiError) => e.kind === 'forbidden')
  })
})

describe('parsePageInfo', () => {
  it('uses what the server says', () => {
    assert.deepEqual(parsePageInfo({ page: 2, limit: 20, total: 45, total_pages: 3 }, 20, 20), { page: 2, limit: 20, total: 45, total_pages: 3 })
  })
  it('fills in a missing or damaged pagination from the rows it has', () => {
    assert.deepEqual(parsePageInfo(undefined, 20, 7), { page: 1, limit: 20, total: 7, total_pages: 1 })
    assert.deepEqual(parsePageInfo({ page: 'x', limit: -3, total: null }, 30, 0), { page: 1, limit: 30, total: 0, total_pages: 0 })
  })
})

describe('describeEvent: the history in words', () => {
  const NAMES: Record<string, string> = { 'fa-1': 'Land and housing', 'fa-2': 'Family law' }
  const context = { focusAreaName: (id: string) => NAMES[id] }
  const ngozi = { id: OTHER_ID, full_name: 'Ngozi Eze' }
  const tunde = { id: '22222222-2222-4222-8222-222222222222', full_name: 'Tunde Bello' }
  const event = (over: Partial<CaseEvent>): CaseEvent => ({
    id: 1,
    created_at: '2026-12-11T10:00:00.000Z',
    event: 'created',
    from_value: null,
    to_value: null,
    reason: null,
    detail: null,
    actor: ngozi,
    profile: null,
    ...over,
  })
  const say = (over: Partial<CaseEvent>) => {
    const s = describeEvent(event(over), context)
    return `${s.actor} ${s.action}${s.note ? ` | ${s.note}` : ''}`
  }

  it('created', () => assert.equal(say({ event: 'created' }), 'Ngozi Eze opened the case'))

  it('a stage change names both stages, and a closed case shows its outcome', () => {
    assert.equal(say({ event: 'status_changed', from_value: 'open', to_value: 'on_hold' }), 'Ngozi Eze changed the stage from Open to On hold')
    assert.equal(
      say({ event: 'status_changed', from_value: 'on_hold', to_value: 'closed', reason: 'referred_out' }),
      'Ngozi Eze changed the stage from On hold to Closed | Outcome: Referred out',
    )
  })

  it('a focus area change names the areas it knows and says "another focus area" for one it does not', () => {
    assert.equal(
      say({ event: 'focus_area_changed', from_value: 'fa-1', to_value: 'fa-2' }),
      'Ngozi Eze moved the case from Land and housing to Family law',
    )
    assert.equal(
      say({ event: 'focus_area_changed', from_value: 'fa-1', to_value: 'retired-id' }),
      'Ngozi Eze moved the case from Land and housing to another focus area',
    )
  })

  it('urgency is "true" or "false" and carries a reason', () => {
    assert.equal(say({ event: 'urgency_changed', from_value: 'false', to_value: 'true', reason: 'Hearing tomorrow' }), 'Ngozi Eze marked the case urgent | Reason: Hearing tomorrow')
    assert.equal(say({ event: 'urgency_changed', from_value: 'true', to_value: 'false' }), 'Ngozi Eze removed the urgent mark')
  })

  it('assignments name the person they are about, and the role', () => {
    assert.equal(say({ event: 'assigned', profile: tunde, to_value: 'lead' }), 'Ngozi Eze assigned Tunde Bello to the case as lead')
    assert.equal(say({ event: 'unassigned', profile: tunde }), 'Ngozi Eze removed Tunde Bello from the case')
    assert.equal(say({ event: 'role_changed', profile: tunde, from_value: 'support', to_value: 'lead' }), 'Ngozi Eze changed the role of Tunde Bello from support to lead')
  })

  it('a person whose login was removed from the firm has no profile; the detail says so', () => {
    assert.equal(
      say({ event: 'unassigned', profile: null, detail: 'The staff member was removed' }),
      'Ngozi Eze removed a staff member from the case | The staff member was removed',
    )
  })

  it('parties, documents and tasks', () => {
    assert.equal(say({ event: 'party_added', detail: 'Mr Obi', to_value: 'opposing_party' }), 'Ngozi Eze added a party: Mr Obi (opposing party)')
    assert.equal(say({ event: 'party_removed', detail: 'Mr Obi', from_value: 'witness' }), 'Ngozi Eze removed a party: Mr Obi (witness)')
    assert.equal(say({ event: 'document_added', detail: 'lease.pdf' }), 'Ngozi Eze added a document: lease.pdf')
    assert.equal(say({ event: 'document_removed', detail: 'lease.pdf', reason: 'Wrong file' }), 'Ngozi Eze removed a document: lease.pdf | Reason: Wrong file')
    assert.equal(say({ event: 'task_added', detail: 'Call the court' }), 'Ngozi Eze added a task: Call the court')
    assert.equal(say({ event: 'task_status_changed', from_value: 'open', to_value: 'done' }), "Ngozi Eze changed a task's status from open to done")
    assert.equal(say({ event: 'task_rescheduled', from_value: '2026-12-10', to_value: '2026-12-12' }).startsWith('Ngozi Eze moved a task from '), true)
    assert.equal(say({ event: 'task_assigned', profile: tunde }), 'Ngozi Eze gave a task to Tunde Bello')
  })

  it('"The system" did it when there is no actor', () => {
    assert.equal(say({ event: 'created', actor: null }), 'The system opened the case')
  })

  it('a type this app has not heard of is shown by name, never dropped', () => {
    assert.equal(say({ event: 'case_archived', detail: 'Moved to storage' }), 'Ngozi Eze recorded: Case archived | Moved to storage')
  })

  it('a hidden name still tells two people apart', () => {
    assert.equal(personLabel({ id: '7a1c2d3e-4f5a-4b6c-8d7e-9f0a1b2c3d4e', full_name: null }), 'A colleague (7a1c2d3e)')
    assert.equal(personLabel({ id: 'x', full_name: '  ' }), 'A colleague (x)')
    assert.equal(personLabel(null), 'Nobody')
  })
})

describe('countries and places', () => {
  it('turns a code into a name, and leaves what it cannot name alone', () => {
    assert.equal(countryName('NG'), 'Nigeria')
    assert.equal(countryName('ng'), 'Nigeria')
    assert.equal(countryName('XX'), undefined)
    assert.equal(countryName('ZZ'), undefined)
    assert.equal(countryName('NGA'), undefined)
    assert.equal(countryName(''), undefined)
    assert.equal(countryName(null), undefined)
  })

  it('writes a place from the parts that are filled in', () => {
    assert.equal(placeText('Ikeja', 'Lagos', 'NG'), 'Ikeja, Lagos, Nigeria')
    assert.equal(placeText(null, 'Lagos', 'NG'), 'Lagos, Nigeria')
    assert.equal(placeText(null, '', 'XX'), 'XX')
    assert.equal(placeText(null, null, null), '')
  })
})

describe('the "just opened" hand-over', () => {
  it('only the state NewCasePage sends counts', () => {
    assert.equal(justOpenedFrom(NEW_CASE_STATE), true)
    assert.equal(justOpenedFrom(null), false)
    assert.equal(justOpenedFrom({ justOpened: 'yes' }), false)
    assert.equal(justOpenedFrom({ from: '/login' }), false)
  })
})
