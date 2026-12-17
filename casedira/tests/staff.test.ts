// Run with: npm test
// The team service against a scripted fake server: no network. Each assertion is something the
// OpenAPI document says about GET /staff, GET /staff/history, GET|PATCH /staff/{id}, .../status,
// .../permissions, .../role and GET|PUT /staff/{id}/focus-areas.
import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { createHttpClient } from '../src/http/client.ts'
import { ApiError, fieldErrors } from '../src/http/errors.ts'
import { createStaffApi, parseStaffMember } from '../src/services/staff.ts'

interface Reply {
  status?: number
  json?: unknown
  headers?: Record<string, string>
}
interface Call {
  url: string
  method: string
  headers: Record<string, string>
  body: string | undefined
}

const ok = (data: unknown, status = 200): Reply => ({ status, json: { success: true, data } })
const fail = (status: number, code: string, message = 'm', details?: unknown): Reply => ({
  status,
  json: { success: false, error: { code, message, ...(details ? { details } : {}) }, timestamp: 'now' },
})

function setup(script: Reply[], fallback: Reply = ok({})) {
  const calls: Call[] = []
  const fetch = async (url: string, init: RequestInit = {}) => {
    calls.push({ url, method: init.method ?? 'GET', headers: { ...(init.headers as Record<string, string>) }, body: init.body as string | undefined })
    const reply = script.shift() ?? fallback
    return new Response(reply.json === undefined ? null : JSON.stringify(reply.json), { status: reply.status ?? 200, headers: reply.headers })
  }
  const http = createHttpClient({ baseUrl: 'https://api.example.test/api/v1', fetch, sleep: async () => {} })
  http.setToken('staff-access-token')
  return { api: createStaffApi(http), calls }
}

const header = (call: Call, name: string) => Object.entries(call.headers).find(([k]) => k.toLowerCase() === name.toLowerCase())?.[1]
const query = (call: Call) => Object.fromEntries(new URL(call.url).searchParams)

const ID = '7a1c2d3e-4f5a-4b6c-8d7e-9f0a1b2c3d4e'
const LAND = '3f2b8c1e-9d4a-4f6b-8a2e-1c5d7e9f0a3b'

/** The documented example of GET /staff/{id}. */
const USER = {
  id: ID,
  email: 'obi@firm.com',
  full_name: 'Obi Paralegal',
  role: 'paralegal',
  title: null,
  status: 'active',
  permissions: { view_focus_cases: true },
  is_director: false,
  created_at: '2026-12-01T09:00:00.000Z',
  activated: true,
  last_sign_in_at: '2026-12-10T08:00:00.000Z',
  focus_areas: [{ id: LAND, name: 'Land', active: true }],
}

const PAGING = { page: 1, limit: 20, total: 1, total_pages: 1 }

describe('list  (GET /staff)', () => {
  it('sends only the filters that are set, with the token, and reads the documented rows', async () => {
    const { api, calls } = setup([ok({ staff: [USER], pagination: PAGING })])
    const result = await api.list({ role: 'paralegal', status: 'active', q: 'obi', page: 2, limit: 20 })

    const [c] = calls
    assert.equal(c.method, 'GET')
    assert.equal(new URL(c.url).pathname, '/api/v1/staff')
    assert.deepEqual(query(c), { role: 'paralegal', status: 'active', q: 'obi', page: '2', limit: '20' })
    assert.equal(header(c, 'Authorization'), 'Bearer staff-access-token')

    assert.equal(result.staff.length, 1)
    assert.deepEqual(result.staff[0], {
      id: ID,
      email: 'obi@firm.com',
      fullName: 'Obi Paralegal',
      role: 'paralegal',
      title: null,
      status: 'active',
      permissions: { view_focus_cases: true },
      isDirector: false,
      createdAt: '2026-12-01T09:00:00.000Z',
      activated: true,
      lastSignInAt: '2026-12-10T08:00:00.000Z',
      focusAreas: [{ id: LAND, name: 'Land', active: true }],
    })
    assert.deepEqual(result.pagination, PAGING)
  })

  it('does not send a 1-character search (the API refuses it with a 400): the list stays unfiltered', async () => {
    const { api, calls } = setup([ok({ staff: [], pagination: { ...PAGING, total: 0, total_pages: 0 } })])
    await api.list({ q: 'o' })
    assert.deepEqual(query(calls[0]), {})
  })

  it('trims the search and cuts it to the documented 100 characters', async () => {
    const { api, calls } = setup([ok({ staff: [], pagination: PAGING })])
    await api.list({ q: `  ${'a'.repeat(150)}  ` })
    assert.equal(query(calls[0]).q, 'a'.repeat(100))
  })

  it('a page past the end is a 200 with no rows and the real total', async () => {
    const { api } = setup([ok({ staff: [], pagination: { page: 9, limit: 20, total: 41, total_pages: 3 } })])
    const result = await api.list({ page: 9 })
    assert.equal(result.staff.length, 0)
    assert.deepEqual(result.pagination, { page: 9, limit: 20, total: 41, total_pages: 3 })
  })

  it('tolerates rows that are not people and a missing pagination, instead of failing the page', async () => {
    const { api } = setup([ok({ staff: [USER, null, 'x', { email: 'no-id@firm.com' }, { id: 'abc' }] })])
    const result = await api.list()
    assert.deepEqual(result.staff.map((m) => m.id), [ID, 'abc'])
    assert.equal(result.pagination.total, 2)
    assert.equal(result.pagination.page, 1)
  })

  it('an answer without a staff list is an empty page, not an error', async () => {
    const { api } = setup([ok({})])
    assert.deepEqual((await api.list()).staff, [])
  })

  it('403 INSUFFICIENT_PERMISSIONS: you lack view_staff', async () => {
    const { api } = setup([fail(403, 'INSUFFICIENT_PERMISSIONS')])
    await assert.rejects(api.list(), (e: ApiError) => e.status === 403 && e.kind === 'forbidden')
  })
})

describe('parseStaffMember', () => {
  it('keeps unknown roles and statuses as they are, and null where the API says it could not check', () => {
    const m = parseStaffMember({ ...USER, role: 'auditor', status: 'archived', activated: null, title: '', last_sign_in_at: null })
    assert.equal(m?.role, 'auditor')
    assert.equal(m?.status, 'archived')
    assert.equal(m?.activated, null)
    assert.equal(m?.title, null)
    assert.equal(m?.lastSignInAt, null)
  })

  it('only trusts a permission that is a boolean, and the Director flag only when true', () => {
    const m = parseStaffMember({ ...USER, permissions: { view_staff: true, edit_cases: 'yes', create_cases: false }, is_director: 'true' })
    assert.deepEqual(m?.permissions, { view_staff: true, create_cases: false })
    assert.equal(m?.isDirector, false)
  })

  it('skips focus areas that are not {id, name}', () => {
    const m = parseStaffMember({ ...USER, focus_areas: [{ id: LAND, name: 'Land', active: false }, { name: 'no id' }, 3] })
    assert.deepEqual(m?.focusAreas, [{ id: LAND, name: 'Land', active: false }])
  })

  it('is null for something that is not a person', () => {
    assert.equal(parseStaffMember(null), null)
    assert.equal(parseStaffMember({ email: 'x@y.z' }), null)
  })
})

describe('history  (GET /staff/history)', () => {
  const ENTRY = {
    id: 41,
    created_at: '2026-12-12T10:00:00.000Z',
    action: 'status_changed',
    details: { from: 'active', to: 'suspended' },
    actor: { id: '5b1c3f0e-7a52-4d6e-9d0a-3f1b2c4d5e6f', full_name: 'Sam Supervisor' },
    target: { id: ID, full_name: 'Obi Paralegal' },
  }

  it('sends the documented filters (target_id, actor_id, action, page, limit) and reads the documented example', async () => {
    const { api, calls } = setup([ok({ history: [ENTRY], pagination: PAGING })])
    const result = await api.history({ targetId: ID, actorId: 'a', action: 'status_changed', page: 3, limit: 20 })
    assert.equal(new URL(calls[0].url).pathname, '/api/v1/staff/history')
    assert.deepEqual(query(calls[0]), { target_id: ID, actor_id: 'a', action: 'status_changed', page: '3', limit: '20' })
    assert.deepEqual(result.history[0], {
      id: '41',
      createdAt: '2026-12-12T10:00:00.000Z',
      action: 'status_changed',
      details: { from: 'active', to: 'suspended' },
      actor: { id: '5b1c3f0e-7a52-4d6e-9d0a-3f1b2c4d5e6f', fullName: 'Sam Supervisor' },
      target: { id: ID, fullName: 'Obi Paralegal' },
    })
  })

  it('an entry with no actor (the technical team or the server) and one with no target are kept', async () => {
    const { api } = setup([ok({ history: [{ ...ENTRY, actor: null }, { ...ENTRY, id: 42, target: null }], pagination: PAGING })])
    const { history } = await api.history()
    assert.equal(history[0].actor, null)
    assert.equal(history[1].target, null)
  })

  it('keeps a change type it does not know, and drops an entry with no action', async () => {
    const { api } = setup([ok({ history: [{ ...ENTRY, action: 'archived', details: 'oops' }, { id: 1 }, 5], pagination: PAGING })])
    const { history } = await api.history()
    assert.equal(history.length, 1)
    assert.equal(history[0].action, 'archived')
    assert.deepEqual(history[0].details, {})
  })
})

describe('get  (GET /staff/{id})', () => {
  it('asks for the one person and reads { user }', async () => {
    const { api, calls } = setup([ok({ user: USER })])
    const m = await api.get(ID)
    assert.equal(new URL(calls[0].url).pathname, `/api/v1/staff/${ID}`)
    assert.equal(calls[0].method, 'GET')
    assert.equal(m.fullName, 'Obi Paralegal')
  })

  it('puts the id in the path safely', async () => {
    const { api, calls } = setup([ok({ user: USER })])
    await api.get('a/b?c')
    assert.equal(new URL(calls[0].url).pathname, '/api/v1/staff/a%2Fb%3Fc')
  })

  it('404: nothing with that id, or you may not see it', async () => {
    const { api } = setup([fail(404, 'NOT_FOUND')])
    await assert.rejects(api.get(ID), (e: ApiError) => e.status === 404 && e.kind === 'not_found')
  })

  it('an answer without a user is an unusable response, not a blank person', async () => {
    const { api } = setup([ok({})])
    await assert.rejects(api.get(ID), (e: ApiError) => e.code === 'INVALID_RESPONSE')
  })
})

describe('update  (PATCH /staff/{id})', () => {
  it('sends only the fields it is given; title null clears it', async () => {
    const { api, calls } = setup([ok({ user: { ...USER, full_name: 'Obinna Paralegal' } })])
    const m = await api.update(ID, { full_name: 'Obinna Paralegal', title: null })
    assert.equal(calls[0].method, 'PATCH')
    assert.deepEqual(JSON.parse(calls[0].body ?? ''), { full_name: 'Obinna Paralegal', title: null })
    assert.equal(m.fullName, 'Obinna Paralegal')
  })

  it('400 VALIDATION_ERROR details reach the fields', async () => {
    const { api } = setup([fail(400, 'VALIDATION_ERROR', 'Validation failed', [{ field: 'full_name', message: 'Too short' }])])
    await assert.rejects(api.update(ID, { full_name: 'x' }), (e: unknown) => fieldErrors(e).full_name === 'Too short')
  })

  it('403 FORBIDDEN (the Director) keeps the server sentence', async () => {
    const { api } = setup([fail(403, 'FORBIDDEN', 'The Director cannot be changed')])
    await assert.rejects(api.update(ID, { title: 'Boss' }), (e: ApiError) => e.status === 403 && /Director/.test(e.message))
  })
})

describe('setStatus  (PATCH /staff/{id}/status)', () => {
  it('suspends and reactivates with the documented body', async () => {
    const { api, calls } = setup([ok({ user: { ...USER, status: 'suspended' } }), ok({ user: USER })])
    assert.equal((await api.setStatus(ID, 'suspended')).status, 'suspended')
    assert.equal((await api.setStatus(ID, 'active')).status, 'active')
    assert.equal(new URL(calls[0].url).pathname, `/api/v1/staff/${ID}/status`)
    assert.equal(calls[0].method, 'PATCH')
    assert.deepEqual(JSON.parse(calls[0].body ?? ''), { status: 'suspended' })
    assert.deepEqual(JSON.parse(calls[1].body ?? ''), { status: 'active' })
  })

  it('does not add an Idempotency-Key (only the 16 documented POSTs carry one)', async () => {
    const { api, calls } = setup([ok({ user: USER })])
    await api.setStatus(ID, 'suspended')
    assert.equal(header(calls[0], 'Idempotency-Key'), undefined)
  })

  it('403: you cannot change your own status', async () => {
    const { api } = setup([fail(403, 'FORBIDDEN', 'You cannot change your own status')])
    await assert.rejects(api.setStatus(ID, 'suspended'), (e: ApiError) => e.kind === 'forbidden' && /own status/.test(e.message))
  })
})

describe('setPermissions  (PATCH /staff/{id}/permissions)', () => {
  it('sends the complete permission set it is given, and nothing else', async () => {
    const { api, calls } = setup([ok({ user: { ...USER, permissions: { view_focus_cases: true, view_case_submissions: true } } })])
    const set = { view_focus_cases: true, view_case_submissions: true, edit_cases: false }
    const m = await api.setPermissions(ID, { permissions: set })
    assert.equal(new URL(calls[0].url).pathname, `/api/v1/staff/${ID}/permissions`)
    assert.deepEqual(JSON.parse(calls[0].body ?? ''), { permissions: set })
    assert.equal(m.permissions.view_case_submissions, true)
  })

  it('sends a preset alone (never together with permissions)', async () => {
    const { api, calls } = setup([ok({ user: USER })])
    await api.setPermissions(ID, { preset: 'supervisor_full' })
    assert.deepEqual(JSON.parse(calls[0].body ?? ''), { preset: 'supervisor_full' })
  })

  it('an empty set is sent as-is: "{} switches everything off (on purpose)"', async () => {
    const { api, calls } = setup([ok({ user: { ...USER, permissions: {} } })])
    await api.setPermissions(ID, { permissions: {} })
    assert.deepEqual(JSON.parse(calls[0].body ?? ''), { permissions: {} })
  })

  it('400 INVALID_INPUT: a preset for a paralegal', async () => {
    const { api } = setup([fail(400, 'INVALID_INPUT', 'Presets are for supervisors only')])
    await assert.rejects(api.setPermissions(ID, { preset: 'supervisor_standard' }), (e: ApiError) => e.kind === 'validation' && /supervisors only/.test(e.message))
  })
})

describe('setRole  (PATCH /staff/{id}/role)', () => {
  it('promotes with a title and a preset', async () => {
    const { api, calls } = setup([ok({ user: { ...USER, role: 'supervisor', title: 'Team Lead', focus_areas: [] } })])
    const m = await api.setRole(ID, { role: 'supervisor', title: 'Team Lead', preset: 'supervisor_standard' })
    assert.equal(new URL(calls[0].url).pathname, `/api/v1/staff/${ID}/role`)
    assert.deepEqual(JSON.parse(calls[0].body ?? ''), { role: 'supervisor', title: 'Team Lead', preset: 'supervisor_standard' })
    assert.equal(m.role, 'supervisor')
    assert.deepEqual(m.focusAreas, [])
  })

  it('demotes by sending only the role', async () => {
    const { api, calls } = setup([ok({ user: USER })])
    await api.setRole(ID, { role: 'paralegal' })
    assert.deepEqual(JSON.parse(calls[0].body ?? ''), { role: 'paralegal' })
  })

  it('400 INVALID_INPUT: the person already has that role', async () => {
    const { api } = setup([fail(400, 'INVALID_INPUT', 'They are already a supervisor')])
    await assert.rejects(api.setRole(ID, { role: 'supervisor', title: 'Lead', preset: 'supervisor_standard' }), (e: ApiError) => e.status === 400 && /already/.test(e.message))
  })
})

describe('focus areas  (GET and PUT /staff/{id}/focus-areas)', () => {
  const ASSIGNED = {
    id: LAND,
    name: 'Land',
    description: 'Land disputes and tenure',
    active: true,
    created_at: '2026-12-13T10:00:00.000Z',
    assigned_at: '2026-12-13T10:05:00.000Z',
    assigned_by: ID,
  }

  it('reads the documented example', async () => {
    const { api, calls } = setup([ok({ focus_areas: [ASSIGNED] })])
    const list = await api.focusAreas(ID)
    assert.equal(new URL(calls[0].url).pathname, `/api/v1/staff/${ID}/focus-areas`)
    assert.deepEqual(list, [
      {
        id: LAND,
        name: 'Land',
        description: 'Land disputes and tenure',
        active: true,
        createdAt: '2026-12-13T10:00:00.000Z',
        assignedAt: '2026-12-13T10:05:00.000Z',
        assignedBy: ID,
      },
    ])
  })

  it('"empty if none" and a retired area is marked, assigned_by may be null', async () => {
    const { api } = setup([ok({ focus_areas: [] }), ok({ focus_areas: [{ ...ASSIGNED, active: false, assigned_by: null, description: null }] })])
    assert.deepEqual(await api.focusAreas(ID), [])
    const [retired] = await api.focusAreas(ID)
    assert.equal(retired.active, false)
    assert.equal(retired.assignedBy, null)
    assert.equal(retired.description, null)
  })

  it('PUT replaces the WHOLE set: it sends the full list, and [] removes them all', async () => {
    const { api, calls } = setup([ok({ focus_areas: [ASSIGNED] }), ok({ focus_areas: [] })])
    await api.replaceFocusAreas(ID, [LAND])
    assert.equal(calls[0].method, 'PUT')
    assert.equal(new URL(calls[0].url).pathname, `/api/v1/staff/${ID}/focus-areas`)
    assert.deepEqual(JSON.parse(calls[0].body ?? ''), { focus_area_ids: [LAND] })

    assert.deepEqual(await api.replaceFocusAreas(ID, []), [])
    assert.deepEqual(JSON.parse(calls[1].body ?? ''), { focus_area_ids: [] })
  })

  it('400 INVALID_INPUT: a retired area cannot be newly assigned (the server sentence is kept)', async () => {
    const { api } = setup([fail(400, 'INVALID_INPUT', 'Land is retired and cannot be newly assigned')])
    await assert.rejects(api.replaceFocusAreas(ID, [LAND]), (e: ApiError) => e.kind === 'validation' && /retired/.test(e.message))
  })
})
