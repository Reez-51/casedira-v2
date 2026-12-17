// Run with: npm test
// The invitation service against a scripted fake server: no network. Each assertion is something the
// OpenAPI document says about POST /staff/paralegals, /staff/supervisors, /staff/{id}/resend-invite,
// GET /staff and POST /auth/accept-invite.
import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { createHttpClient } from '../src/http/client.ts'
import { ApiError, fieldErrors } from '../src/http/errors.ts'
import { isValidIdempotencyKey } from '../src/http/idempotency.ts'
import { createInvitationsApi } from '../src/services/invitations.ts'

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
  return { api: createInvitationsApi(http), calls, http }
}

/** Header lookup that does not care about case. */
const header = (call: Call, name: string) => Object.entries(call.headers).find(([k]) => k.toLowerCase() === name.toLowerCase())?.[1]

const KEY = '7d9e2f3a-1b4c-4d5e-8f6a-9b0c1d2e3f4a'
const USER = {
  id: '7a1c2d3e-4f5a-4b6c-8d7e-9f0a1b2c3d4e',
  email: 'ngozi@firm.com',
  full_name: 'Ngozi Eze',
  role: 'paralegal',
  title: null,
  status: 'active',
  permissions: { view_focus_cases: true },
}

describe('inviteParalegal  (POST /staff/paralegals)', () => {
  it('sends the documented body with the signed-in token, the cookie setting and the key it is given', async () => {
    const { api, calls } = setup([ok({ user: USER, email_sent: true }, 201)])
    const result = await api.inviteParalegal({ full_name: 'Ngozi Eze', email: 'ngozi@firm.com' }, KEY)

    const [c] = calls
    assert.equal(c.url, 'https://api.example.test/api/v1/staff/paralegals')
    assert.equal(c.method, 'POST')
    assert.deepEqual(JSON.parse(c.body ?? ''), { full_name: 'Ngozi Eze', email: 'ngozi@firm.com' })
    assert.equal(header(c, 'Authorization'), 'Bearer staff-access-token')
    assert.equal(header(c, 'Idempotency-Key'), KEY)
    assert.equal(header(c, 'Content-Type'), 'application/json')
    assert.equal(c.credentials, 'include')

    assert.equal(result.emailSent, true)
    assert.deepEqual(result.person, {
      id: USER.id,
      email: 'ngozi@firm.com',
      fullName: 'Ngozi Eze',
      role: 'paralegal',
      title: null,
      status: 'active',
      activated: false, // just created: it cannot have been activated
    })
  })

  it('sends focus_area_ids when given', async () => {
    const { api, calls } = setup([ok({ user: USER, email_sent: true }, 201)])
    await api.inviteParalegal({ full_name: 'Ngozi Eze', email: 'ngozi@firm.com', focus_area_ids: ['3f2b8c1e-9d4a-4f6b-8a2e-1c5d7e9f0a3b'] }, KEY)
    assert.deepEqual(JSON.parse(calls[0].body ?? '').focus_area_ids, ['3f2b8c1e-9d4a-4f6b-8a2e-1c5d7e9f0a3b'])
  })

  it('reports email_sent: false (the account exists but the email failed) without throwing', async () => {
    const { api } = setup([ok({ user: USER, email_sent: false }, 201)])
    assert.equal((await api.inviteParalegal({ full_name: 'Ngozi Eze', email: 'ngozi@firm.com' }, KEY)).emailSent, false)
  })

  it('a lost answer is retried ONCE with the SAME key: one invitation, not two', async () => {
    const { api, calls } = setup([{ network: true }, ok({ user: USER, email_sent: true }, 201, { 'Idempotent-Replayed': 'true' })])
    const result = await api.inviteParalegal({ full_name: 'Ngozi Eze', email: 'ngozi@firm.com' }, KEY)
    assert.equal(calls.length, 2)
    assert.equal(header(calls[0], 'Idempotency-Key'), KEY)
    assert.equal(header(calls[1], 'Idempotency-Key'), KEY)
    assert.equal(result.person.id, USER.id)
  })

  it('409 ALREADY_EXISTS: someone with this email already has an account', async () => {
    const { api } = setup([fail(409, 'ALREADY_EXISTS', 'A person with this email already exists')])
    await assert.rejects(api.inviteParalegal({ full_name: 'Ngozi Eze', email: 'ngozi@firm.com' }, KEY), (e: ApiError) => {
      assert.equal(e.code, 'ALREADY_EXISTS')
      assert.equal(e.status, 409)
      assert.equal(e.kind, 'conflict')
      return true
    })
  })

  it('403 INSUFFICIENT_PERMISSIONS and 400 VALIDATION_ERROR with field details', async () => {
    const forbidden = setup([fail(403, 'INSUFFICIENT_PERMISSIONS')])
    await assert.rejects(forbidden.api.inviteParalegal({ full_name: 'N E', email: 'n@f.co' }, KEY), (e: ApiError) => e.kind === 'forbidden')

    const invalid = setup([fail(400, 'VALIDATION_ERROR', 'Validation failed', [{ field: 'email', message: 'Invalid email address' }])])
    await assert.rejects(invalid.api.inviteParalegal({ full_name: 'N E', email: 'bad' }, KEY), (e: ApiError) => {
      assert.deepEqual(fieldErrors(e), { email: 'Invalid email address' })
      return true
    })
  })

  it('429: not retried, and says how long to wait', async () => {
    const { api, calls } = setup([fail(429, 'RATE_LIMIT_EXCEEDED', 'Too many requests', undefined, { 'Retry-After': '120' })])
    await assert.rejects(api.inviteParalegal({ full_name: 'N E', email: 'n@f.co' }, KEY), (e: ApiError) => {
      assert.equal(e.kind, 'rate_limited')
      assert.equal(e.retryAfterSeconds, 120)
      assert.match(e.message, /2 minutes/)
      return true
    })
    assert.equal(calls.length, 1)
  })

  it('an answer without a readable user is an INVALID_RESPONSE, not a crash', async () => {
    const { api } = setup([ok({ email_sent: true }, 201)])
    await assert.rejects(api.inviteParalegal({ full_name: 'N E', email: 'n@f.co' }, KEY), (e: ApiError) => e.code === 'INVALID_RESPONSE')
  })
})

describe('inviteSupervisor  (POST /staff/supervisors)', () => {
  it('sends full_name, email, title and preset, with a key', async () => {
    const { api, calls } = setup([ok({ user: { ...USER, role: 'supervisor', title: 'Team Lead' }, email_sent: true }, 201)])
    const result = await api.inviteSupervisor({ full_name: 'Ada Obi', email: 'ada@firm.com', title: 'Team Lead', preset: 'supervisor_standard' }, KEY)
    assert.equal(calls[0].url, 'https://api.example.test/api/v1/staff/supervisors')
    assert.deepEqual(JSON.parse(calls[0].body ?? ''), { full_name: 'Ada Obi', email: 'ada@firm.com', title: 'Team Lead', preset: 'supervisor_standard' })
    assert.equal(header(calls[0], 'Idempotency-Key'), KEY)
    assert.equal(result.person.role, 'supervisor')
    assert.equal(result.person.title, 'Team Lead')
  })

  it('403 FORBIDDEN (granting more than you hold) is shown as the server wrote it', async () => {
    const { api } = setup([fail(403, 'FORBIDDEN', 'You cannot grant permissions you do not hold.')])
    await assert.rejects(api.inviteSupervisor({ full_name: 'Ada Obi', email: 'a@f.co', title: 'Director', preset: 'supervisor_full' }, KEY), (e: ApiError) => {
      assert.equal(e.kind, 'forbidden')
      assert.match(e.message, /cannot grant permissions/)
      return true
    })
  })
})

describe('resendInvite  (POST /staff/{id}/resend-invite)', () => {
  it('posts to the person, with an empty JSON body and a key', async () => {
    const { api, calls } = setup([ok({ email_sent: true })])
    const result = await api.resendInvite(USER.id, KEY)
    assert.equal(calls[0].url, `https://api.example.test/api/v1/staff/${USER.id}/resend-invite`)
    assert.equal(calls[0].method, 'POST')
    assert.equal(calls[0].body, '{}')
    assert.equal(header(calls[0], 'Idempotency-Key'), KEY)
    assert.deepEqual(result, { emailSent: true })
  })

  it('email_sent: false is reported, not thrown', async () => {
    const { api } = setup([ok({ email_sent: false })])
    assert.deepEqual(await api.resendInvite(USER.id, KEY), { emailSent: false })
  })

  it('409 CONFLICT (already activated or suspended), 404 and 403 are errors with their codes', async () => {
    for (const [status, code] of [[409, 'CONFLICT'], [404, 'NOT_FOUND'], [403, 'INSUFFICIENT_PERMISSIONS']] as const) {
      const { api } = setup([fail(status, code)])
      await assert.rejects(api.resendInvite(USER.id, KEY), (e: ApiError) => e.status === status && e.code === code, `${status} ${code}`)
    }
  })

  it('encodes the id in the path', async () => {
    const { api, calls } = setup([ok({ email_sent: true })])
    await api.resendInvite('a/b?c', KEY)
    assert.ok(calls[0].url.endsWith('/staff/a%2Fb%3Fc/resend-invite'), calls[0].url)
  })
})

describe('acceptInvite  (POST /auth/accept-invite)', () => {
  const TOKEN = 'b4c0d2e38c5f6071b2c3d4e5f6071829'
  const PASSWORD = 'my-Own-passw0rd-2026!'

  it('sends exactly { token, new_password }, public: no bearer token, no idempotency key', async () => {
    const { api, calls } = setup([ok({ email: 'ngozi@firm.com', message: 'Your account is active. You can now log in with your new password.' })])
    const result = await api.acceptInvite(TOKEN, PASSWORD)

    const [c] = calls
    assert.equal(c.url, 'https://api.example.test/api/v1/auth/accept-invite')
    assert.equal(c.method, 'POST')
    assert.deepEqual(JSON.parse(c.body ?? ''), { token: TOKEN, new_password: PASSWORD })
    assert.equal(header(c, 'Authorization'), undefined, 'a public endpoint gets no access token, even if a staff member is signed in here')
    assert.equal(header(c, 'Idempotency-Key'), undefined)
    assert.ok(!c.url.includes(TOKEN), 'the token travels in the body, never in the URL')

    assert.equal(result.email, 'ngozi@firm.com')
    assert.match(result.message, /active/)
  })

  it('does NOT sign anyone in: it only reports the email', async () => {
    const { api, http } = setup([ok({ email: 'ngozi@firm.com', message: 'ok' })])
    http.setToken(null)
    await api.acceptInvite(TOKEN, PASSWORD)
    assert.equal(http.getToken(), null)
  })

  it('400 INVALID_TOKEN (invalid, used or expired): an error with that code, once, no retry', async () => {
    const { api, calls } = setup([fail(400, 'INVALID_TOKEN', 'This link is invalid or has expired. Please request a new one.')])
    await assert.rejects(api.acceptInvite(TOKEN, PASSWORD), (e: ApiError) => {
      assert.equal(e.code, 'INVALID_TOKEN')
      assert.equal(e.status, 400)
      assert.ok(!e.message.includes(TOKEN) && !e.message.includes(PASSWORD), 'the error text never repeats the token or the password')
      return true
    })
    assert.equal(calls.length, 1)
  })

  it('400 VALIDATION_ERROR on new_password carries the server\'s rule text', async () => {
    const { api } = setup([fail(400, 'VALIDATION_ERROR', 'Validation failed', [{ field: 'new_password', message: 'Password must contain a symbol' }])])
    await assert.rejects(api.acceptInvite(TOKEN, 'Abcdefghijk1'), (e: ApiError) => {
      assert.deepEqual(fieldErrors(e), { new_password: 'Password must contain a symbol' })
      assert.equal(e.message, 'Password must contain a symbol')
      return true
    })
  })

  it('429 gives the wait; 503 and a dead network are errors the form can show and retry', async () => {
    const limited = setup([fail(429, 'RATE_LIMIT_EXCEEDED', 'Too many requests', undefined, { 'Retry-After': '45' })])
    await assert.rejects(limited.api.acceptInvite(TOKEN, PASSWORD), (e: ApiError) => e.kind === 'rate_limited' && /45 seconds/.test(e.message))

    const down = setup([fail(503, 'EXTERNAL_SERVICE_ERROR', 'Sign-in is temporarily unavailable.')])
    await assert.rejects(down.api.acceptInvite(TOKEN, PASSWORD), (e: ApiError) => e.kind === 'unavailable')

    const offline = setup([{ network: true }])
    await assert.rejects(offline.api.acceptInvite(TOKEN, PASSWORD), (e: ApiError) => e.kind === 'network')
    assert.equal(offline.calls.length, 1, 'a single-use token is never re-sent automatically')
  })

  it('an expired STAFF session does not interfere: a public call never triggers a refresh', async () => {
    const { api, calls } = setup([fail(401, 'TOKEN_EXPIRED', 'Token has expired')])
    await assert.rejects(api.acceptInvite(TOKEN, PASSWORD))
    assert.equal(calls.length, 1)
    assert.ok(!calls.some((c) => c.url.endsWith('/auth/refresh')))
  })

  it('a success answer with no email still succeeds (the form then just does not pre-fill)', async () => {
    const { api } = setup([ok({})])
    const result = await api.acceptInvite(TOKEN, PASSWORD)
    assert.equal(result.email, '')
    assert.match(result.message, /active/)
  })
})

describe('listAwaitingActivation  (GET /staff)', () => {
  const member = (n: number, activated: boolean | null) => ({
    id: `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`,
    email: `p${n}@firm.com`,
    full_name: `Person ${n}`,
    role: n % 2 ? 'paralegal' : 'supervisor',
    title: n % 2 ? null : 'Team Lead',
    status: 'active',
    activated,
  })

  it('asks for active staff, 100 a page, and keeps those with activated === false', async () => {
    const { api, calls } = setup([
      ok({ staff: [member(1, false), member(2, true), member(3, null), member(4, false)], pagination: { page: 1, limit: 100, total: 4, total_pages: 1 } }),
    ])
    const { people, truncated } = await api.listAwaitingActivation()
    assert.equal(calls.length, 1)
    assert.ok(calls[0].url.includes('status=active') && calls[0].url.includes('limit=100') && calls[0].url.includes('page=1'), calls[0].url)
    assert.deepEqual(people.map((p) => p.fullName), ['Person 1', 'Person 4'])
    assert.equal(people[1].role, 'supervisor')
    assert.equal(people[1].title, 'Team Lead')
    assert.equal(truncated, false)
  })

  it('reads every page the server reports', async () => {
    const { api, calls } = setup([
      ok({ staff: [member(1, false)], pagination: { page: 1, limit: 100, total: 101, total_pages: 2 } }),
      ok({ staff: [member(2, false)], pagination: { page: 2, limit: 100, total: 101, total_pages: 2 } }),
    ])
    const { people } = await api.listAwaitingActivation()
    assert.equal(calls.length, 2)
    assert.ok(calls[1].url.includes('page=2'))
    assert.deepEqual(people.map((p) => p.fullName), ['Person 1', 'Person 2'])
  })

  it('skips malformed rows and survives an odd answer', async () => {
    const { api } = setup([ok({ staff: [null, 7, { id: 5 }, { id: 'x', email: 'a@b.co', role: 'robot', activated: false }, member(9, false)] })])
    const { people } = await api.listAwaitingActivation()
    assert.deepEqual(people.map((p) => p.fullName), ['Person 9'])

    const odd = setup([ok({})])
    assert.deepEqual((await odd.api.listAwaitingActivation()).people, [])
  })

  it('403 (no view_staff) is an error for the caller to show', async () => {
    const { api } = setup([fail(403, 'INSUFFICIENT_PERMISSIONS')])
    await assert.rejects(api.listAwaitingActivation(), (e: ApiError) => e.kind === 'forbidden')
  })
})

describe('the keys used for invitations', () => {
  it('are valid Idempotency-Key values when generated by the keeper (UUID)', () => {
    assert.equal(isValidIdempotencyKey(KEY), true)
  })
})
