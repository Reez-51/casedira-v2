// Run with: npm test   (Node's built-in test runner; no extra dependencies)
// The small pure parts of src/http: configuration, errors, idempotency keys, query strings.
import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { DEFAULT_TURNSTILE_SITE_KEY, RAILWAY_API_BASE, normalizeBaseUrl, resolveConfig } from '../src/http/resolveConfig.ts'
import { ApiError, classify, describeFailure, fieldErrors, userMessage, waitText } from '../src/http/errors.ts'
import { createIdempotencyKeeper, isValidIdempotencyKey, newIdempotencyKey, supportsIdempotency } from '../src/http/idempotency.ts'
import { buildQuery } from '../src/http/query.ts'

describe('resolveConfig', () => {
  const dev = { production: false }
  const prod = { production: true }

  it('defaults to the Railway API', () => {
    const c = resolveConfig({}, dev)
    assert.equal(c.apiBaseUrl, RAILWAY_API_BASE)
    assert.equal(c.turnstileSiteKey, DEFAULT_TURNSTILE_SITE_KEY)
    assert.deepEqual(c.issues, [])
  })

  it('takes VITE_API_BASE_URL, trimmed, without trailing slashes', () => {
    assert.equal(normalizeBaseUrl('  https://x.test/api/v1//  '), 'https://x.test/api/v1')
    assert.equal(resolveConfig({ VITE_API_BASE_URL: ' https://x.test/api/v1/ ' }, dev).apiBaseUrl, 'https://x.test/api/v1')
    assert.equal(resolveConfig({ VITE_API_BASE_URL: '' }, dev).apiBaseUrl, RAILWAY_API_BASE)
  })

  it('production: an http API address is an error (mixed content)', () => {
    const issues = resolveConfig({ VITE_API_BASE_URL: 'http://x.test/api/v1', VITE_TURNSTILE_SITE_KEY: 'k' }, prod).issues
    assert.deepEqual(issues.map((i) => i.level), ['error'])
    assert.equal(resolveConfig({ VITE_API_BASE_URL: 'http://localhost:4010/api/v1' }, dev).issues.length, 0)
  })

  it('a path as the address needs a host rewrite: a warning in production, fine in dev', () => {
    assert.equal(resolveConfig({ VITE_API_BASE_URL: '/api/v1', VITE_TURNSTILE_SITE_KEY: 'k' }, dev).issues.length, 0)
    const issues = resolveConfig({ VITE_API_BASE_URL: '/api/v1', VITE_TURNSTILE_SITE_KEY: 'k' }, prod).issues
    assert.match(issues[0].message, /rewrite/)
  })

  it('rejects nonsense and a host with no /api/v1 path', () => {
    assert.equal(resolveConfig({ VITE_API_BASE_URL: 'api.example.test' }, dev).issues[0].level, 'error')
    assert.equal(resolveConfig({ VITE_API_BASE_URL: '//evil.test/api' }, dev).issues[0].level, 'error')
    assert.match(resolveConfig({ VITE_API_BASE_URL: 'https://x.test' }, dev).issues[0].message, /no path/)
  })

  it('production warns when the built-in Turnstile key is used, and about the dead mock flag', () => {
    assert.match(resolveConfig({}, prod).issues[0].message, /Turnstile/)
    assert.equal(resolveConfig({ VITE_TURNSTILE_SITE_KEY: 'my-key' }, prod).issues.length, 0)
    assert.equal(resolveConfig({ VITE_TURNSTILE_SITE_KEY: 'my-key' }, prod).turnstileSiteKey, 'my-key')
    assert.match(resolveConfig({ VITE_USE_MOCK: 'true' }, dev).issues[0].message, /no effect/)
  })
})

describe('errors', () => {
  it('classify reads the code first, then the status', () => {
    assert.equal(classify(401, 'TOKEN_EXPIRED'), 'session_expired')
    assert.equal(classify(401, 'INVALID_CREDENTIALS'), 'unauthenticated')
    assert.equal(classify(409, 'IDEMPOTENCY_IN_PROGRESS'), 'idempotency_in_progress')
    assert.equal(classify(409, 'ALREADY_EXISTS'), 'conflict')
    assert.equal(classify(422, 'ANYTHING'), 'idempotency_key_reused')
    assert.equal(classify(0, 'NETWORK_ERROR'), 'network')
    assert.equal(classify(418, 'TEAPOT'), 'unknown')
  })

  it('ApiError keeps the shape the app already used: message, code, status, details', () => {
    const e = new ApiError('m', 'C', 400, [1])
    assert.deepEqual([e.message, e.code, e.status, e.details, e.name], ['m', 'C', 400, [1], 'ApiError'])
    assert.ok(e instanceof Error)
  })

  it('fieldErrors keeps the first message per field and ignores junk', () => {
    const e = new ApiError('m', 'VALIDATION_ERROR', 400, [{ field: 'a', message: 'one' }, { field: 'a', message: 'two' }, null, { field: 3 }, 'x'])
    assert.deepEqual(fieldErrors(e), { a: 'one' })
    assert.deepEqual(fieldErrors(new Error('x')), {})
    assert.deepEqual(fieldErrors(undefined), {})
  })

  it('waitText', () => {
    assert.equal(waitText(1), '1 second')
    assert.equal(waitText(45), '45 seconds')
    assert.equal(waitText(120), '2 minutes')
    assert.equal(waitText(900), '15 minutes')
  })

  it('describeFailure never shows router text or "Validation failed" alone', () => {
    assert.equal(describeFailure({ status: 400, code: 'VALIDATION_ERROR', message: 'Validation failed' }), 'Some details need fixing.')
    assert.equal(describeFailure({ status: 400, code: 'INVALID_INPUT', message: 'File type not allowed' }), 'File type not allowed')
    assert.match(describeFailure({ status: 503, code: 'EXTERNAL_SERVICE_ERROR' }), /temporarily unavailable/)
    assert.match(describeFailure({ status: 0, code: 'NETWORK_ERROR' }), /connection/)
  })

  it('userMessage', () => {
    assert.equal(userMessage(new Error('boom')), 'boom')
    assert.equal(userMessage('nope'), 'Something went wrong. Try again.')
    assert.equal(userMessage(null, 'custom'), 'custom')
  })
})

describe('idempotency', () => {
  it('knows the 16 documented operations, and only those', () => {
    const yes = [
      '/staff/paralegals', '/staff/supervisors', '/staff/abc/resend-invite', '/focus-areas',
      '/public/applications/uploads', '/public/applications', '/applications/abc/invite', '/cases',
      '/submissions/abc/convert', '/cases/abc/notes', '/cases/abc/parties', '/cases/abc/documents/uploads',
      '/cases/abc/documents', '/cases/abc/tasks', '/public/submissions/uploads', '/public/submissions',
    ]
    for (const path of yes) assert.equal(supportsIdempotency('POST', path), true, path)
    assert.equal(yes.length, 16)
    assert.equal(supportsIdempotency('post', '/cases?x=1'), true)
    for (const path of ['/auth/login', '/auth/logout', '/cases/abc', '/cases/abc/documents/d1/remove', '/public/submissions/status', '/staff/abc/status', '/submissions/abc', '/cases/a/b/notes']) {
      assert.equal(supportsIdempotency('POST', path), false, path)
    }
    assert.equal(supportsIdempotency('GET', '/cases'), false)
    assert.equal(supportsIdempotency('PATCH', '/cases'), false)
  })

  it('keys are valid for the documented pattern (16-128 of [A-Za-z0-9_:.-]) and different each time', () => {
    const a = newIdempotencyKey()
    assert.ok(isValidIdempotencyKey(a))
    assert.notEqual(a, newIdempotencyKey())
    assert.equal(isValidIdempotencyKey('short'), false)
    assert.equal(isValidIdempotencyKey('x'.repeat(129)), false)
    assert.equal(isValidIdempotencyKey('has space 0123456789'), false)
  })

  it('a keeper holds one key per submission until it is done', () => {
    let n = 0
    const keeper = createIdempotencyKeeper(() => `key-${++n}-0123456789ab`)
    assert.equal(keeper.current(), 'key-1-0123456789ab')
    assert.equal(keeper.current(), 'key-1-0123456789ab') // a double click or a retry after an error
    keeper.done() // the submission succeeded
    assert.equal(keeper.current(), 'key-2-0123456789ab')
  })

  it('a keeper given a fingerprint keeps the key for the same request and renews it for a different one', () => {
    let n = 0
    const keeper = createIdempotencyKeeper(() => `key-${++n}-0123456789ab`)
    assert.equal(keeper.current('{"email":"a@x.test"}'), 'key-1-0123456789ab')
    assert.equal(keeper.current('{"email":"a@x.test"}'), 'key-1-0123456789ab') // same request: same key
    // The person edited the form after a lost answer: a key stands for ONE request, so this is a new key.
    assert.equal(keeper.current('{"email":"b@x.test"}'), 'key-2-0123456789ab')
    assert.equal(keeper.current('{"email":"b@x.test"}'), 'key-2-0123456789ab')
    keeper.done()
    assert.equal(keeper.current('{"email":"b@x.test"}'), 'key-3-0123456789ab')
  })
})

describe('buildQuery', () => {
  it('leaves out unset values, writes booleans and numbers, repeats arrays', () => {
    assert.equal(buildQuery({ page: 1, limit: 12, q: '', status: undefined, urgent: false, none: null }), 'page=1&limit=12&urgent=false')
    assert.equal(buildQuery({ id: ['a', 'b'] }), 'id=a&id=b')
    assert.equal(buildQuery(undefined), '')
    assert.equal(buildQuery({ q: 'a&b c' }), 'q=a%26b+c')
  })
})
