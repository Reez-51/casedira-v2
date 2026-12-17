// Run with: npm test
// The focus-area service and form rules against a scripted fake server: no network. Each assertion
// is something the OpenAPI document says about GET/POST /focus-areas and PATCH /focus-areas/{id}.
import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { activeFilterOf, FOCUS_AREA_LIMITS, validateFocusAreaEdit, validateNewFocusArea } from '../src/forms/focusArea.ts'
import { createHttpClient } from '../src/http/client.ts'
import { ApiError, fieldErrors } from '../src/http/errors.ts'
import { isValidIdempotencyKey } from '../src/http/idempotency.ts'
import { createFocusAreasApi } from '../src/services/focusAreas.ts'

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
const fail = (status: number, code: string, message = 'm', details?: unknown): Reply => ({
  status,
  json: { success: false, error: { code, message, ...(details ? { details } : {}) }, timestamp: 'now' },
})

function setup(script: Reply[]) {
  const calls: Call[] = []
  const fetch = async (url: string, init: RequestInit = {}) => {
    calls.push({ url, method: init.method ?? 'GET', headers: { ...(init.headers as Record<string, string>) }, body: init.body as string | undefined })
    const reply = script.shift() ?? ok({})
    if (reply.network) throw new TypeError('fetch failed')
    return new Response(reply.json === undefined ? null : JSON.stringify(reply.json), { status: reply.status ?? 200, headers: reply.headers })
  }
  const http = createHttpClient({ baseUrl: 'https://api.example.test/api/v1', fetch, sleep: async () => {} })
  http.setToken('staff-access-token')
  return { api: createFocusAreasApi(http), calls }
}

const header = (call: Call, name: string) => Object.entries(call.headers).find(([k]) => k.toLowerCase() === name.toLowerCase())?.[1]
const KEY = '7d9e2f3a-1b4c-4d5e-8f6a-9b0c1d2e3f4a'
const ID = '3f2b8c1e-9d4a-4f6b-8a2e-1c5d7e9f0a3b'
const LAND = { id: ID, name: 'Land', description: 'Land disputes and tenure', active: true, created_at: '2026-12-13T10:00:00.000Z' }

describe('list  (GET /focus-areas)', () => {
  it('without a filter it asks for everything (retired ones included) and reads the documented example', async () => {
    const { api, calls } = setup([ok({ focus_areas: [LAND] })])
    const list = await api.list()
    assert.equal(new URL(calls[0].url).pathname, '/api/v1/focus-areas')
    assert.equal(new URL(calls[0].url).search, '')
    assert.deepEqual(list, [{ id: ID, name: 'Land', description: 'Land disputes and tenure', active: true, createdAt: '2026-12-13T10:00:00.000Z' }])
  })

  it('sends active=true for a picker and active=false for the retired', async () => {
    const { api, calls } = setup([ok({ focus_areas: [] }), ok({ focus_areas: [] })])
    await api.list({ active: true })
    await api.list({ active: false })
    assert.equal(new URL(calls[0].url).search, '?active=true')
    assert.equal(new URL(calls[1].url).search, '?active=false')
  })

  it('keeps the server order (it sorts by name) and skips entries that are not {id, name}', async () => {
    const { api } = setup([ok({ focus_areas: [{ ...LAND, name: 'B' }, { name: 'no id' }, null, { ...LAND, id: 'x', name: 'A', description: '', active: false }] })])
    const list = await api.list()
    assert.deepEqual(list.map((a) => a.name), ['B', 'A'])
    assert.equal(list[1].description, null)
    assert.equal(list[1].active, false)
  })

  it('an answer without the list is an empty list', async () => {
    const { api } = setup([ok({})])
    assert.deepEqual(await api.list(), [])
  })
})

describe('create  (POST /focus-areas)', () => {
  it('sends the body with the key it is given and reads the 201', async () => {
    const { api, calls } = setup([ok({ focus_area: LAND }, 201)])
    const area = await api.create({ name: 'Land', description: 'Land disputes and tenure' }, KEY)
    assert.equal(calls[0].method, 'POST')
    assert.deepEqual(JSON.parse(calls[0].body ?? ''), { name: 'Land', description: 'Land disputes and tenure' })
    assert.equal(header(calls[0], 'Idempotency-Key'), KEY)
    assert.equal(header(calls[0], 'Authorization'), 'Bearer staff-access-token')
    assert.equal(area.id, ID)
    assert.equal(area.active, true)
  })

  it('a lost answer is retried once with the SAME key: one focus area, not two', async () => {
    const { api, calls } = setup([{ network: true }, ok({ focus_area: LAND }, 201, { 'Idempotent-Replayed': 'true' })])
    await api.create({ name: 'Land' }, KEY)
    assert.equal(calls.length, 2)
    assert.equal(header(calls[0], 'Idempotency-Key'), KEY)
    assert.equal(header(calls[1], 'Idempotency-Key'), KEY)
    assert.ok(isValidIdempotencyKey(header(calls[1], 'Idempotency-Key') ?? ''))
  })

  it('409 ALREADY_EXISTS: another area has that name', async () => {
    const { api } = setup([fail(409, 'ALREADY_EXISTS', 'A focus area with this name already exists')])
    await assert.rejects(api.create({ name: 'land' }, KEY), (e: ApiError) => e.code === 'ALREADY_EXISTS' && e.status === 409)
  })

  it('400 VALIDATION_ERROR details reach the fields', async () => {
    const { api } = setup([fail(400, 'VALIDATION_ERROR', 'Validation failed', [{ field: 'name', message: 'Too short' }])])
    await assert.rejects(api.create({ name: 'x' }, KEY), (e: unknown) => fieldErrors(e).name === 'Too short')
  })

  it('403: you lack manage_focus_areas', async () => {
    const { api } = setup([fail(403, 'INSUFFICIENT_PERMISSIONS')])
    await assert.rejects(api.create({ name: 'Land' }, KEY), (e: ApiError) => e.kind === 'forbidden')
  })

  it('422 is the idempotency key being reused, never a form error', async () => {
    const { api } = setup([fail(422, 'IDEMPOTENCY_KEY_REUSED')])
    await assert.rejects(api.create({ name: 'Land' }, KEY), (e: ApiError) => e.kind === 'idempotency_key_reused')
  })

  it('a 201 without the focus area is an unusable response', async () => {
    const { api } = setup([ok({}, 201)])
    await assert.rejects(api.create({ name: 'Land' }, KEY), (e: ApiError) => e.code === 'INVALID_RESPONSE')
  })
})

describe('update  (PATCH /focus-areas/{id})', () => {
  it('retires with { active: false } and restores with { active: true }, as PATCH with no idempotency key', async () => {
    const { api, calls } = setup([ok({ focus_area: { ...LAND, active: false } }), ok({ focus_area: LAND })])
    assert.equal((await api.update(ID, { active: false })).active, false)
    assert.equal((await api.update(ID, { active: true })).active, true)
    assert.equal(calls[0].method, 'PATCH')
    assert.equal(new URL(calls[0].url).pathname, `/api/v1/focus-areas/${ID}`)
    assert.deepEqual(JSON.parse(calls[0].body ?? ''), { active: false })
    assert.deepEqual(JSON.parse(calls[1].body ?? ''), { active: true })
    assert.equal(header(calls[0], 'Idempotency-Key'), undefined)
  })

  it('sends description: null to clear it', async () => {
    const { api, calls } = setup([ok({ focus_area: { ...LAND, description: null } })])
    const area = await api.update(ID, { description: null })
    assert.deepEqual(JSON.parse(calls[0].body ?? ''), { description: null })
    assert.equal(area.description, null)
  })

  it('409 ALREADY_EXISTS on a rename, 404 for a missing area', async () => {
    const { api } = setup([fail(409, 'ALREADY_EXISTS'), fail(404, 'NOT_FOUND')])
    await assert.rejects(api.update(ID, { name: 'Family' }), (e: ApiError) => e.code === 'ALREADY_EXISTS')
    await assert.rejects(api.update(ID, { name: 'Family' }), (e: ApiError) => e.kind === 'not_found')
  })
})

describe('form rules: a new focus area', () => {
  it('trims, and leaves the description out when it is empty', () => {
    assert.deepEqual(validateNewFocusArea({ name: '  Land  ', description: '   ' }).body, { name: 'Land' })
    assert.deepEqual(validateNewFocusArea({ name: 'Land', description: ' Land disputes ' }).body, { name: 'Land', description: 'Land disputes' })
  })

  it('the name is 2 to 100 characters', () => {
    assert.ok(validateNewFocusArea({ name: 'L', description: '' }).errors.name)
    assert.ok(validateNewFocusArea({ name: ' L ', description: '' }).errors.name)
    assert.equal(validateNewFocusArea({ name: 'La', description: '' }).errors.name, undefined)
    assert.equal(validateNewFocusArea({ name: 'x'.repeat(FOCUS_AREA_LIMITS.nameMax), description: '' }).errors.name, undefined)
    assert.ok(validateNewFocusArea({ name: 'x'.repeat(FOCUS_AREA_LIMITS.nameMax + 1), description: '' }).errors.name)
  })

  it('the description is at most 500 characters', () => {
    assert.equal(validateNewFocusArea({ name: 'Land', description: 'x'.repeat(500) }).errors.description, undefined)
    const tooLong = validateNewFocusArea({ name: 'Land', description: 'x'.repeat(501) })
    assert.ok(tooLong.errors.description)
    assert.equal(tooLong.body, null)
  })
})

describe('form rules: editing a focus area', () => {
  const current = { name: 'Land', description: 'Land disputes' as string | null }

  it('sends only the fields that changed', () => {
    assert.deepEqual(validateFocusAreaEdit(current, { name: 'Land and housing', description: 'Land disputes' }).body, { name: 'Land and housing' })
    assert.deepEqual(validateFocusAreaEdit(current, { name: 'Land', description: 'Tenure' }).body, { description: 'Tenure' })
  })

  it('an emptied description clears it (null), and an already empty one is unchanged', () => {
    assert.deepEqual(validateFocusAreaEdit(current, { name: 'Land', description: '  ' }).body, { description: null })
    const none = validateFocusAreaEdit({ name: 'Land', description: null }, { name: 'Land', description: '' })
    assert.equal(none.unchanged, true)
    assert.equal(none.body, null)
  })

  it('nothing changed is not an error and sends nothing; a bad name stops it', () => {
    const same = validateFocusAreaEdit(current, { name: ' Land ', description: 'Land disputes' })
    assert.equal(same.unchanged, true)
    assert.deepEqual(same.errors, {})
    const bad = validateFocusAreaEdit(current, { name: 'L', description: 'Land disputes' })
    assert.ok(bad.errors.name)
    assert.equal(bad.unchanged, false)
  })
})

describe('the list filter', () => {
  it('maps the three views to the documented `active` parameter', () => {
    assert.equal(activeFilterOf('all'), undefined)
    assert.equal(activeFilterOf('active'), true)
    assert.equal(activeFilterOf('retired'), false)
  })
})
