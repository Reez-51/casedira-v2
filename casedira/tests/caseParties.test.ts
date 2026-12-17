// Run with: npm test
// The case-parties service against a scripted fake server (no network) and the party form rules.
// Each assertion is something the OpenAPI document says about GET/POST /cases/{id}/parties and
// PATCH/DELETE /cases/{id}/parties/{partyId}.
import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  EMPTY_PARTY_FORM,
  PARTY_LIMITS,
  formFromParty,
  isEmptyPatch,
  looksLikePhone,
  validateNewParty,
  validatePartyEdit,
  type PartyLike,
} from '../src/forms/party.ts'
import { createHttpClient } from '../src/http/client.ts'
import { ApiError, fieldErrors } from '../src/http/errors.ts'
import { createCasePartiesApi, parseParty } from '../src/services/caseParties.ts'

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
    if (reply.network) throw new TypeError('fetch failed')
    return new Response(reply.json === undefined ? null : JSON.stringify(reply.json), { status: reply.status ?? 200, headers: reply.headers })
  }
  const http = createHttpClient({ baseUrl: 'https://api.example.test/api/v1', fetch, sleep: async () => {} })
  http.setToken('staff-access-token')
  return { api: createCasePartiesApi(http), calls }
}

const header = (call: Call, name: string) => Object.entries(call.headers).find(([k]) => k.toLowerCase() === name.toLowerCase())?.[1]

const CASE_ID = '4c7e0a1b-2d3f-4a5b-8c6d-7e8f9a0b1c2d'
const PARTY_ID = '9b1c2d3e-4f5a-4b6c-8d7e-9f0a1b2c3d4e'
const KEY = '7d9e2f3a-1b4c-4d5e-8f6a-9b0c1d2e3f4a'

const RAW_PARTY = {
  id: PARTY_ID,
  role: 'opposing_party',
  name: 'Chidi Landlord',
  organization: 'Landlord & Sons Ltd',
  email: 'chidi@example.com',
  phone: '+2348035550199',
  notes: 'Lives next door to the property.',
  created_by: { id: '7a1c2d3e-4f5a-4b6c-8d7e-9f0a1b2c3d4e', full_name: 'Obi Paralegal' },
  created_at: '2026-12-12T10:15:30.000Z',
  updated_at: '2026-12-13T08:00:00.000Z',
}

describe('list  (GET /cases/{id}/parties)', () => {
  it('asks for the case\'s parties and reads every documented field', async () => {
    const { api, calls } = setup([ok({ parties: [RAW_PARTY] })])
    const parties = await api.list(CASE_ID)

    assert.equal(calls[0].url, `https://api.example.test/api/v1/cases/${CASE_ID}/parties`)
    assert.equal(calls[0].method, 'GET')
    assert.equal(header(calls[0], 'Authorization'), 'Bearer staff-access-token')
    assert.equal(header(calls[0], 'Idempotency-Key'), undefined, 'a read carries no key')
    assert.deepEqual(parties, [
      {
        id: PARTY_ID,
        role: 'opposing_party',
        name: 'Chidi Landlord',
        organization: 'Landlord & Sons Ltd',
        email: 'chidi@example.com',
        phone: '+2348035550199',
        notes: 'Lives next door to the property.',
        createdBy: { id: '7a1c2d3e-4f5a-4b6c-8d7e-9f0a1b2c3d4e', fullName: 'Obi Paralegal' },
        createdAt: '2026-12-12T10:15:30.000Z',
        updatedAt: '2026-12-13T08:00:00.000Z',
      },
    ])
  })

  it('keeps the server\'s order (oldest first), tolerates nulls, and skips what is not a party', async () => {
    const second = { ...RAW_PARTY, id: 'b', name: 'Ada Witness', role: 'witness', organization: null, email: null, phone: null, notes: null, created_by: null }
    const { api } = setup([ok({ parties: [RAW_PARTY, { nope: true }, 42, second] })])
    const parties = await api.list(CASE_ID)
    assert.deepEqual(parties.map((p) => p.name), ['Chidi Landlord', 'Ada Witness'])
    assert.equal(parties[1].organization, null)
    assert.equal(parties[1].createdBy, null)
  })

  it('an unknown role is shown as "other", not dropped', () => {
    assert.equal(parseParty({ ...RAW_PARTY, role: 'mystery' })?.role, 'other')
  })

  it('a person whose name the API hides keeps their id', () => {
    const party = parseParty({ ...RAW_PARTY, created_by: { id: 'abc', full_name: null } })
    assert.deepEqual(party?.createdBy, { id: 'abc', fullName: null })
  })

  it('an answer that is not the documented shape is an INVALID_RESPONSE, not an empty list', async () => {
    const { api } = setup([ok({ something: 'else' })])
    await assert.rejects(api.list(CASE_ID), (e: ApiError) => e.code === 'INVALID_RESPONSE')
  })

  it('404: a case you may not see looks the same as one that does not exist', async () => {
    const { api } = setup([fail(404, 'NOT_FOUND')])
    await assert.rejects(api.list(CASE_ID), (e: ApiError) => e.kind === 'not_found')
  })

  it('puts the case id in the path encoded, so an odd id cannot change the route', async () => {
    const { api, calls } = setup([ok({ parties: [] })])
    await api.list('a/b?c')
    assert.equal(calls[0].url, 'https://api.example.test/api/v1/cases/a%2Fb%3Fc/parties')
  })
})

describe('add  (POST /cases/{id}/parties)', () => {
  it('sends the body and the Idempotency-Key it is given, and returns the party', async () => {
    const { api, calls } = setup([ok({ party: RAW_PARTY }, 201)])
    const party = await api.add(CASE_ID, { role: 'opposing_party', name: 'Chidi Landlord', phone: '+234 803 555 0199' }, KEY)

    assert.equal(calls[0].method, 'POST')
    assert.equal(calls[0].url, `https://api.example.test/api/v1/cases/${CASE_ID}/parties`)
    assert.deepEqual(JSON.parse(calls[0].body ?? ''), { role: 'opposing_party', name: 'Chidi Landlord', phone: '+234 803 555 0199' })
    assert.equal(header(calls[0], 'Idempotency-Key'), KEY)
    assert.equal(party.id, PARTY_ID)
  })

  it('a lost answer is retried ONCE with the SAME key: one party, not two', async () => {
    const { api, calls } = setup([{ network: true }, ok({ party: RAW_PARTY }, 201)])
    await api.add(CASE_ID, { role: 'witness', name: 'Ada Witness' }, KEY)
    assert.equal(calls.length, 2)
    assert.equal(header(calls[0], 'Idempotency-Key'), KEY)
    assert.equal(header(calls[1], 'Idempotency-Key'), KEY)
  })

  it('400 VALIDATION_ERROR: the details name the fields', async () => {
    const { api } = setup([fail(400, 'VALIDATION_ERROR', 'Validation failed', [{ field: 'email', message: 'Invalid email' }])])
    await assert.rejects(api.add(CASE_ID, { role: 'witness', name: 'Ada Witness' }, KEY), (e: ApiError) => {
      assert.equal(e.kind, 'validation')
      assert.deepEqual(fieldErrors(e), { email: 'Invalid email' })
      return true
    })
  })

  it('403: not assigned to the case, and not a supervisor who may edit every case', async () => {
    const { api } = setup([fail(403, 'INSUFFICIENT_PERMISSIONS')])
    await assert.rejects(api.add(CASE_ID, { role: 'witness', name: 'Ada Witness' }, KEY), (e: ApiError) => {
      assert.equal(e.kind, 'forbidden')
      assert.match(e.message, /permission/)
      return true
    })
  })

  it('422 is IDEMPOTENCY_KEY_REUSED, never a form error', async () => {
    const { api } = setup([fail(422, 'IDEMPOTENCY_KEY_REUSED')])
    await assert.rejects(api.add(CASE_ID, { role: 'witness', name: 'Ada Witness' }, KEY), (e: ApiError) => e.kind === 'idempotency_key_reused')
  })

  it('a 201 without a party in it is an invalid answer', async () => {
    const { api } = setup([ok({}, 201)])
    await assert.rejects(api.add(CASE_ID, { role: 'witness', name: 'Ada Witness' }, KEY), (e: ApiError) => e.code === 'INVALID_RESPONSE')
  })
})

describe('update  (PATCH /cases/{id}/parties/{partyId})', () => {
  it('sends exactly the patch it is given, with no Idempotency-Key (PATCH is not one of the keyed operations)', async () => {
    const { api, calls } = setup([ok({ party: { ...RAW_PARTY, organization: null } })])
    const party = await api.update(CASE_ID, PARTY_ID, { organization: null, notes: 'Moved abroad.' })

    assert.equal(calls[0].method, 'PATCH')
    assert.equal(calls[0].url, `https://api.example.test/api/v1/cases/${CASE_ID}/parties/${PARTY_ID}`)
    assert.deepEqual(JSON.parse(calls[0].body ?? ''), { organization: null, notes: 'Moved abroad.' })
    assert.equal(header(calls[0], 'Idempotency-Key'), undefined)
    assert.equal(party.organization, null)
  })
})

describe('remove  (DELETE /cases/{id}/parties/{partyId})', () => {
  it('deletes and resolves on the documented { id, removed: true }', async () => {
    const { api, calls } = setup([ok({ id: PARTY_ID, removed: true })])
    await api.remove(CASE_ID, PARTY_ID)
    assert.equal(calls[0].method, 'DELETE')
    assert.equal(calls[0].url, `https://api.example.test/api/v1/cases/${CASE_ID}/parties/${PARTY_ID}`)
    assert.equal(calls[0].body, undefined)
  })

  it('404: it was already removed (or you may not see the case)', async () => {
    const { api } = setup([fail(404, 'NOT_FOUND')])
    await assert.rejects(api.remove(CASE_ID, PARTY_ID), (e: ApiError) => e.kind === 'not_found')
  })
})

/* ------------------------------------------------------------------ form rules */

const SAVED: PartyLike = {
  role: 'opposing_party',
  name: 'Chidi Landlord',
  organization: 'Landlord & Sons Ltd',
  email: 'chidi@example.com',
  phone: '+2348035550199',
  notes: 'Lives next door.',
}

describe('validateNewParty', () => {
  it('needs a name of at least 2 characters; everything else is optional and left out when empty', () => {
    assert.equal(validateNewParty({ ...EMPTY_PARTY_FORM, name: ' ' }).errors.name !== undefined, true)
    assert.equal(validateNewParty({ ...EMPTY_PARTY_FORM, name: 'A' }).body, null)
    const { body, errors } = validateNewParty({ ...EMPTY_PARTY_FORM, role: 'counsel', name: '  Ada Eze  ' })
    assert.deepEqual(errors, {})
    assert.deepEqual(body, { role: 'counsel', name: 'Ada Eze' })
  })

  it('trims and sends the optional fields that are filled', () => {
    const { body } = validateNewParty({ role: 'witness', name: 'Ada Eze', organization: ' Eze & Co ', email: ' ada@eze.com ', phone: '+234 803 555 0199', notes: ' saw it ' })
    assert.deepEqual(body, { role: 'witness', name: 'Ada Eze', organization: 'Eze & Co', email: 'ada@eze.com', phone: '+234 803 555 0199', notes: 'saw it' })
  })

  it('applies the documented limits', () => {
    const long = (n: number) => 'x'.repeat(n)
    assert.ok(validateNewParty({ ...EMPTY_PARTY_FORM, name: long(PARTY_LIMITS.nameMax + 1) }).errors.name)
    assert.ok(validateNewParty({ ...EMPTY_PARTY_FORM, name: 'Ada', organization: 'x' }).errors.organization, 'organization: 2 to 255 when given')
    assert.ok(validateNewParty({ ...EMPTY_PARTY_FORM, name: 'Ada', organization: long(256) }).errors.organization)
    assert.ok(validateNewParty({ ...EMPTY_PARTY_FORM, name: 'Ada', notes: long(2001) }).errors.notes)
    assert.equal(validateNewParty({ ...EMPTY_PARTY_FORM, name: 'Ada', notes: long(2000) }).body !== null, true)
    assert.ok(validateNewParty({ ...EMPTY_PARTY_FORM, name: 'Ada', email: 'not-an-email' }).errors.email)
  })

  it('a phone number needs the country code', () => {
    assert.equal(looksLikePhone('+234 803 555 0199'), true)
    assert.equal(looksLikePhone('+2348035550199'), true)
    assert.equal(looksLikePhone('+1 (415) 555-2671'), true)
    assert.equal(looksLikePhone('0803 555 0199'), false)
    assert.equal(looksLikePhone('+123'), false)
    assert.equal(looksLikePhone('+1234567890123456'), false)
    assert.equal(looksLikePhone('+234 abc'), false)
    assert.ok(validateNewParty({ ...EMPTY_PARTY_FORM, name: 'Ada', phone: '0803 555 0199' }).errors.phone)
  })
})

describe('validatePartyEdit: only what changed is sent', () => {
  it('nothing changed -> an empty patch', () => {
    const { body } = validatePartyEdit(SAVED, formFromParty(SAVED))
    assert.deepEqual(body, {})
    assert.equal(isEmptyPatch(body!), true)
  })

  it('one changed field -> only that field', () => {
    const form = { ...formFromParty(SAVED), notes: 'Moved abroad.' }
    assert.deepEqual(validatePartyEdit(SAVED, form).body, { notes: 'Moved abroad.' })
    assert.deepEqual(validatePartyEdit(SAVED, { ...formFromParty(SAVED), role: 'witness' }).body, { role: 'witness' })
  })

  it('emptying an optional field sends null (the documented way to clear it)', () => {
    const form = { ...formFromParty(SAVED), organization: '', email: '  ', phone: '', notes: '' }
    assert.deepEqual(validatePartyEdit(SAVED, form).body, { organization: null, email: null, phone: null, notes: null })
  })

  it('a change of capitals in an email is not a change (the server lower-cases it)', () => {
    assert.deepEqual(validatePartyEdit(SAVED, { ...formFromParty(SAVED), email: 'Chidi@Example.com' }).body, {})
  })

  it('the name cannot be emptied', () => {
    const { body, errors } = validatePartyEdit(SAVED, { ...formFromParty(SAVED), name: ' ' })
    assert.equal(body, null)
    assert.ok(errors.name)
  })

  it('an old value that would not pass today does not block saving something else', () => {
    const old: PartyLike = { ...SAVED, organization: 'X' }
    assert.deepEqual(validatePartyEdit(old, { ...formFromParty(old), notes: 'hello' }).body, { notes: 'hello' })
  })

  it('a changed field is checked', () => {
    assert.ok(validatePartyEdit(SAVED, { ...formFromParty(SAVED), phone: '12345' }).errors.phone)
    assert.ok(validatePartyEdit(SAVED, { ...formFromParty(SAVED), email: 'nope' }).errors.email)
  })
})
