// Run with: npm test
// The password-reset service against a scripted fake server, and the pure rules behind it: what the
// OpenAPI document says about POST /auth/forgot-password and POST /auth/reset-password.
import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { FORGOT_CONFIRMATION, forgotEmailProblem, isPlausibleResetToken } from '../src/forms/passwordReset.ts'
import { confirmProblem, passwordProblem } from '../src/forms/password.ts'
import { createHttpClient } from '../src/http/client.ts'
import { ApiError, fieldErrors } from '../src/http/errors.ts'
import { createPasswordResetApi } from '../src/services/passwordReset.ts'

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

const ok = (data: unknown): Reply => ({ status: 200, json: { success: true, data } })
const fail = (status: number, code: string, message = 'm', details?: unknown, headers?: Record<string, string>): Reply => ({
  status,
  json: { success: false, error: { code, message, ...(details ? { details } : {}) }, timestamp: 'now' },
  headers,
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
  return { api: createPasswordResetApi(http), calls }
}

const header = (call: Call, name: string) => Object.entries(call.headers).find(([k]) => k.toLowerCase() === name.toLowerCase())?.[1]
const TOKEN = 'k3J9xQ2mP7vR5tY8wZ1aB4cD6eF0gH'

describe('forgotPassword  (POST /auth/forgot-password)', () => {
  it('sends the trimmed email and the CAPTCHA token; no access token, no key', async () => {
    const { api, calls } = setup([ok({ message: 'If that email exists, a link was sent.' })])
    await api.forgotPassword('  Ngozi@Firm.com ', 'turnstile-token')
    const [c] = calls
    assert.equal(c.url, 'https://api.example.test/api/v1/auth/forgot-password')
    assert.equal(c.method, 'POST')
    assert.deepEqual(JSON.parse(c.body ?? ''), { email: 'Ngozi@Firm.com', captcha_token: 'turnstile-token' })
    assert.equal(header(c, 'Authorization'), undefined)
    assert.equal(header(c, 'Idempotency-Key'), undefined)
  })

  it('leaves captcha_token out when there is none', async () => {
    const { api, calls } = setup([ok({ message: 'x' })])
    await api.forgotPassword('a@b.co', undefined)
    assert.deepEqual(JSON.parse(calls[0].body ?? ''), { email: 'a@b.co' })
  })

  it('resolves to nothing: whatever the server wrote cannot reach the page', async () => {
    const { api } = setup([ok({ message: 'An account with that email exists and a link was sent.' })])
    assert.equal(await api.forgotPassword('a@b.co', 't'), undefined)
  })

  it('is not retried after a lost answer', async () => {
    const { api, calls } = setup([{ network: true }])
    await assert.rejects(api.forgotPassword('a@b.co', 't'), (e: ApiError) => e.kind === 'network')
    assert.equal(calls.length, 1)
  })

  it('429 says how long to wait; 403 and 503 are errors', async () => {
    const limited = setup([fail(429, 'RATE_LIMIT_EXCEEDED', 'x', undefined, { 'Retry-After': '120' })])
    await assert.rejects(limited.api.forgotPassword('a@b.co', 't'), (e: ApiError) => e.kind === 'rate_limited' && /2 minutes/.test(e.message))
    const origin = setup([fail(403, 'FORBIDDEN', 'Origin not allowed')])
    await assert.rejects(origin.api.forgotPassword('a@b.co', 't'), (e: ApiError) => e.kind === 'forbidden')
    const down = setup([fail(503, 'EXTERNAL_SERVICE_ERROR')])
    await assert.rejects(down.api.forgotPassword('a@b.co', 't'), (e: ApiError) => e.kind === 'unavailable')
  })

  it('400 with a field detail (a bad address, a failed CAPTCHA) is readable', async () => {
    const { api } = setup([fail(400, 'VALIDATION_ERROR', 'Validation failed', [{ field: 'captcha_token', message: 'CAPTCHA failed' }])])
    await assert.rejects(api.forgotPassword('a@b.co', 't'), (e: ApiError) => {
      assert.deepEqual(fieldErrors(e), { captcha_token: 'CAPTCHA failed' })
      return true
    })
  })
})

describe('resetPassword  (POST /auth/reset-password)', () => {
  it('sends the token and the new password, with no access token and no key', async () => {
    const { api, calls } = setup([ok({ message: 'Password changed.' })])
    await api.resetPassword(TOKEN, 'Correct-Horse-9-Battery')
    const [c] = calls
    assert.equal(c.url, 'https://api.example.test/api/v1/auth/reset-password')
    assert.deepEqual(JSON.parse(c.body ?? ''), { token: TOKEN, new_password: 'Correct-Horse-9-Battery' })
    assert.equal(header(c, 'Authorization'), undefined)
    assert.equal(header(c, 'Idempotency-Key'), undefined)
  })

  it('400 INVALID_TOKEN (invalid, used or expired) keeps its code so the page can tell it from a bad password', async () => {
    const { api } = setup([fail(400, 'INVALID_TOKEN', 'Invalid or expired token')])
    await assert.rejects(api.resetPassword(TOKEN, 'Correct-Horse-9-Battery'), (e: ApiError) => e.code === 'INVALID_TOKEN' && e.status === 400)
  })

  it('400 VALIDATION_ERROR on new_password is a field error (the link is not used up)', async () => {
    const { api } = setup([fail(400, 'VALIDATION_ERROR', 'Validation failed', [{ field: 'new_password', message: 'Password is too common' }])])
    await assert.rejects(api.resetPassword(TOKEN, 'Correct-Horse-9-Battery'), (e: ApiError) => {
      assert.equal(e.code, 'VALIDATION_ERROR')
      assert.deepEqual(fieldErrors(e), { new_password: 'Password is too common' })
      return true
    })
  })

  it('is not retried after a lost answer (the link works once)', async () => {
    const { api, calls } = setup([{ network: true }])
    await assert.rejects(api.resetPassword(TOKEN, 'Correct-Horse-9-Battery'), (e: ApiError) => e.kind === 'network')
    assert.equal(calls.length, 1)
  })

  it('429 and 503', async () => {
    const limited = setup([fail(429, 'RATE_LIMIT_EXCEEDED', 'x', undefined, { 'Retry-After': '30' })])
    await assert.rejects(limited.api.resetPassword(TOKEN, 'Correct-Horse-9-Battery'), (e: ApiError) => e.kind === 'rate_limited')
    const down = setup([fail(503, 'EXTERNAL_SERVICE_ERROR')])
    await assert.rejects(down.api.resetPassword(TOKEN, 'Correct-Horse-9-Battery'), (e: ApiError) => e.kind === 'unavailable')
  })
})

describe('the reset-link token', () => {
  it('is plausible between 16 and 512 characters without spaces', () => {
    assert.equal(isPlausibleResetToken(TOKEN), true)
    assert.equal(isPlausibleResetToken('x'.repeat(16)), true)
    assert.equal(isPlausibleResetToken('x'.repeat(15)), false)
    assert.equal(isPlausibleResetToken('x'.repeat(512)), true)
    assert.equal(isPlausibleResetToken('x'.repeat(513)), false)
    assert.equal(isPlausibleResetToken(`${TOKEN} extra`), false)
    assert.equal(isPlausibleResetToken(null), false)
    assert.equal(isPlausibleResetToken(42), false)
  })
})

describe('the forgot-password email check', () => {
  it('asks for an address that looks like one, at most 254 characters', () => {
    assert.equal(forgotEmailProblem('ngozi@firm.com'), null)
    assert.equal(forgotEmailProblem('  ngozi@firm.com  '), null)
    assert.match(forgotEmailProblem('')!, /Enter the email/)
    assert.match(forgotEmailProblem('not an email')!, /does not look like an email/)
    assert.match(forgotEmailProblem(`${'a'.repeat(250)}@x.co`)!, /at most 254/)
  })

  it('the confirmation is one fixed sentence that does not claim an account exists', () => {
    assert.match(FORGOT_CONFIRMATION, /^If that email address belongs to a CaseDira staff account/)
    assert.doesNotMatch(FORGOT_CONFIRMATION, /does not (exist|have)|no account|not found|we sent/i)
  })
})

describe('the new-password rules the reset page reuses (12-128 characters, upper, lower, number, symbol)', () => {
  it('accepts a strong password and explains a weak one', () => {
    assert.equal(passwordProblem('Correct-Horse-9-Battery'), null)
    assert.match(passwordProblem('short')!, /needs/)
    assert.match(passwordProblem('')!, /Choose a password/)
    assert.equal(confirmProblem('Correct-Horse-9-Battery', 'Correct-Horse-9-Battery'), null)
    assert.match(confirmProblem('Correct-Horse-9-Battery', 'other')!, /do not match/)
  })
})
