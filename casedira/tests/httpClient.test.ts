// Run with: npm test   (Node's built-in test runner; no extra dependencies)
// The HTTP client against a scripted fake server: no network. Every behaviour here is one the
// OpenAPI document asks of a client (see src/http/client.ts).
import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { createHttpClient, isNoStore, retryAfterSeconds } from '../src/http/client.ts'
import { ApiError, fieldErrors } from '../src/http/errors.ts'
import { isValidIdempotencyKey } from '../src/http/idempotency.ts'

interface Reply {
  status?: number
  json?: unknown
  text?: string
  headers?: Record<string, string>
  /** Reject like a dropped connection. */
  network?: boolean
  /** Never answer (until aborted). */
  hang?: boolean
}
interface Call {
  url: string
  method: string
  headers: Record<string, string>
  body: string | undefined
  credentials?: string
  cache?: string
}

const ok = (data: unknown = {}, headers?: Record<string, string>): Reply => ({ status: 200, json: { success: true, data }, headers })
const fail = (status: number, code: string, message = 'm', extra: Partial<Reply> = {}, details?: unknown): Reply => ({
  status,
  json: { success: false, error: { code, message, ...(details ? { details } : {}) }, timestamp: 'now' },
  ...extra,
})

/** Answers each request with the next scripted reply (or `fallback`). */
function server(script: Array<Reply | ((call: Call) => Reply)>, fallback: Reply = ok()) {
  const calls: Call[] = []
  const fetch = async (url: string, init: RequestInit = {}) => {
    const call: Call = {
      url,
      method: init.method ?? 'GET',
      headers: { ...(init.headers as Record<string, string>) },
      body: init.body as string | undefined,
      credentials: init.credentials,
      cache: init.cache,
    }
    calls.push(call)
    const step = script.shift() ?? fallback
    const reply = typeof step === 'function' ? step(call) : step
    if (reply.network) throw new TypeError('fetch failed')
    if (reply.hang) {
      await new Promise((_, reject) => init.signal?.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError'))))
    }
    const body = reply.text ?? (reply.json === undefined ? '' : JSON.stringify(reply.json))
    return new Response(body || null, { status: reply.status ?? 200, headers: reply.headers })
  }
  return { fetch, calls }
}

const BASE = 'https://api.example.test/api/v1'
const noSleep = async () => {}

describe('requests', () => {
  it('a GET: query without empty values, JSON accept, cookies, no cache, no body headers', async () => {
    const s = server([ok({ cases: [] })])
    const http = createHttpClient({ baseUrl: BASE + '/', fetch: s.fetch })
    await http.get('/cases', { query: { page: 2, urgent: true, q: '', status: undefined } })
    const [c] = s.calls
    assert.equal(c.url, `${BASE}/cases?page=2&urgent=true`)
    assert.equal(c.method, 'GET')
    assert.equal(c.headers.Accept, 'application/json')
    assert.equal(c.headers['Content-Type'], undefined)
    assert.equal(c.headers.Authorization, undefined)
    assert.equal(c.body, undefined)
    assert.equal(c.credentials, 'include')
    assert.equal(c.cache, 'no-store')
  })

  it('sends the access token as a bearer, and only when asked to', async () => {
    const s = server([])
    const http = createHttpClient({ baseUrl: BASE, fetch: s.fetch })
    http.setToken('tok-1')
    await http.get('/auth/me')
    await http.get('/public/focus-areas', { auth: false })
    assert.equal(s.calls[0].headers.Authorization, 'Bearer tok-1')
    assert.equal(s.calls[1].headers.Authorization, undefined)
    http.setToken(null)
    await http.get('/auth/me')
    assert.equal(s.calls[2].headers.Authorization, undefined)
  })

  it('POST, PUT and PATCH always send a JSON body ({} when there is none); DELETE sends none', async () => {
    const s = server([])
    const http = createHttpClient({ baseUrl: BASE, fetch: s.fetch })
    await http.post('/auth/logout')
    await http.put('/cases/1/assignments', { lead_id: 'x' })
    await http.patch('/cases/1', { title: 'T' })
    await http.delete('/cases/1/parties/2')
    assert.deepEqual(s.calls.map((c) => [c.method, c.body, c.headers['Content-Type']]), [
      ['POST', '{}', 'application/json'],
      ['PUT', '{"lead_id":"x"}', 'application/json'],
      ['PATCH', '{"title":"T"}', 'application/json'],
      ['DELETE', undefined, undefined],
    ])
  })

  it('a cacheable public call can opt out of no-store', async () => {
    const s = server([])
    const http = createHttpClient({ baseUrl: BASE, fetch: s.fetch })
    await http.get('/public/focus-areas', { auth: false, cache: 'default' })
    assert.equal(s.calls[0].cache, 'default')
  })
})

describe('responses', () => {
  it('unwraps { success, data }; passes other JSON (like /health) through; an empty body is null', async () => {
    const s = server([ok({ a: 1 }), { json: { status: 'ok' } }, { status: 204 }])
    const http = createHttpClient({ baseUrl: BASE, fetch: s.fetch })
    assert.deepEqual(await http.get('/x'), { a: 1 })
    assert.deepEqual(await http.get('/health'), { status: 'ok' })
    assert.equal(await http.get('/y'), null)
  })

  it('reports whether the answer was a replay of an earlier Idempotency-Key', async () => {
    const s = server([ok({}, { 'Idempotent-Replayed': 'true' }), ok()])
    const http = createHttpClient({ baseUrl: BASE, fetch: s.fetch })
    assert.equal((await http.requestFull('POST', '/cases')).replayed, true)
    assert.equal((await http.requestFull('POST', '/cases')).replayed, false)
  })

  it('a web page where JSON should be (a wrong API address) is INVALID_RESPONSE, not a crash', async () => {
    const s = server([{ status: 200, text: '<!doctype html><html></html>' }])
    const http = createHttpClient({ baseUrl: BASE, fetch: s.fetch })
    await assert.rejects(http.get('/cases'), (e: ApiError) => e.code === 'INVALID_RESPONSE' && e.kind === 'invalid_response' && /wrong server/.test(e.message))
  })

  it('isNoStore and retryAfterSeconds read the headers the API sends', () => {
    assert.equal(isNoStore(new Headers({ 'Cache-Control': 'no-store' })), true)
    assert.equal(isNoStore(new Headers({ 'Cache-Control': 'private, No-Store' })), true)
    assert.equal(isNoStore(new Headers({ 'Cache-Control': 'public, max-age=60' })), false)
    assert.equal(isNoStore(new Headers()), false)
    assert.equal(retryAfterSeconds(new Headers({ 'Retry-After': '30' })), 30)
    assert.ok((retryAfterSeconds(new Headers({ 'Retry-After': new Date(Date.now() + 20_000).toUTCString() })) ?? 0) > 0)
    assert.equal(retryAfterSeconds(new Headers({ 'RateLimit-Reset': '900' })), 900)
    assert.equal(retryAfterSeconds(new Headers()), undefined)
  })
})

describe('errors', () => {
  const run = async (reply: Reply) => {
    const http = createHttpClient({ baseUrl: BASE, fetch: server([reply]).fetch })
    return http.get('/x').then(
      () => assert.fail('should have thrown'),
      (e: ApiError) => e,
    )
  }

  it('400: the first field message is the message, the details are kept', async () => {
    const details = [{ field: 'email', message: 'Invalid email address' }, { field: 'password', message: 'Password is required' }]
    const e = await run(fail(400, 'VALIDATION_ERROR', 'Validation failed', {}, details))
    assert.equal(e.kind, 'validation')
    assert.equal(e.status, 400)
    assert.equal(e.message, 'Invalid email address')
    assert.deepEqual(fieldErrors(e), { email: 'Invalid email address', password: 'Password is required' })
  })

  it('401: wrong credentials keep the server wording; other 401s ask to sign in', async () => {
    const wrong = await run(fail(401, 'INVALID_CREDENTIALS', 'Invalid email or password'))
    assert.equal(wrong.kind, 'unauthenticated')
    assert.equal(wrong.message, 'Invalid email or password')
    const none = await run(fail(401, 'UNAUTHORIZED', 'Authentication required'))
    assert.equal(none.message, 'Please sign in to continue.')
    const gone = await run(fail(401, 'SESSION_EXPIRED', 'You are not logged in.'))
    assert.equal(gone.kind, 'session_expired')
  })

  it('403: a missing permission, a suspended account, and a website the API does not allow', async () => {
    assert.equal((await run(fail(403, 'INSUFFICIENT_PERMISSIONS'))).message, "You don't have permission to do that.")
    assert.match((await run(fail(403, 'ACCOUNT_SUSPENDED'))).message, /suspended/)
    const origin = await run(fail(403, 'FORBIDDEN', 'Origin not allowed'))
    assert.equal(origin.kind, 'forbidden')
    assert.match(origin.message, /website isn't allowed/)
  })

  it('404: "nothing there, or you may not see it"; the router message is not shown', async () => {
    const e = await run(fail(404, 'NOT_FOUND', 'Route GET /api/v1/x not found'))
    assert.equal(e.kind, 'not_found')
    assert.doesNotMatch(e.message, /Route GET/)
  })

  it('409 conflict keeps the database explanation', async () => {
    const e = await run(fail(409, 'CONFLICT', 'That move is not allowed from the current stage.'))
    assert.equal(e.kind, 'conflict')
    assert.equal(e.message, 'That move is not allowed from the current stage.')
  })

  it('413 too large, 503 unavailable, 5xx server', async () => {
    assert.equal((await run(fail(413, 'PAYLOAD_TOO_LARGE'))).kind, 'payload_too_large')
    assert.equal((await run(fail(503, 'EXTERNAL_SERVICE_ERROR'))).kind, 'unavailable')
    assert.equal((await run(fail(500, 'INTERNAL_ERROR'))).kind, 'server')
  })

  it('422 is IDEMPOTENCY_KEY_REUSED in this API, never a form error', async () => {
    const e = await run(fail(422, 'IDEMPOTENCY_KEY_REUSED'))
    assert.equal(e.kind, 'idempotency_key_reused')
    assert.match(e.message, /already used with different details/)
  })

  it('429 carries Retry-After, and says how long to wait', async () => {
    const e = await run(fail(429, 'RATE_LIMIT_EXCEEDED', 'Too many', { headers: { 'Retry-After': '45' } }))
    assert.equal(e.kind, 'rate_limited')
    assert.equal(e.retryAfterSeconds, 45)
    assert.equal(e.message, 'Too many attempts. Try again in 45 seconds.')
    const minutes = await run(fail(429, 'RATE_LIMIT_EXCEEDED', 'Too many', { headers: { 'Retry-After': '900' } }))
    assert.equal(minutes.message, 'Too many attempts. Try again in 15 minutes.')
  })

  it('a non-JSON error page (a proxy 502) is still an ApiError with the status', async () => {
    const e = await run({ status: 502, text: '<html>Bad gateway</html>' })
    assert.equal(e.status, 502)
    assert.equal(e.code, 'HTTP_502')
    assert.equal(e.kind, 'server')
  })

  it('no answer is NETWORK_ERROR (status 0)', async () => {
    const e = await run({ network: true })
    assert.deepEqual([e.code, e.status, e.kind], ['NETWORK_ERROR', 0, 'network'])
  })

  it('tells onNetworkError when there was no answer (and only then)', async () => {
    const seen: string[] = []
    const http = createHttpClient({ baseUrl: BASE, fetch: server([{ network: true }, fail(500, 'X')]).fetch, onNetworkError: (u) => seen.push(u) })
    await assert.rejects(http.get('/a'))
    await assert.rejects(http.get('/b'))
    assert.deepEqual(seen, [`${BASE}/a`])
  })

  it('a request that takes too long is TIMEOUT; the caller can cancel with ABORTED', async () => {
    const http = createHttpClient({ baseUrl: BASE, fetch: server([{ hang: true }, { hang: true }]).fetch, timeoutMs: 15 })
    await assert.rejects(http.get('/x'), (e: ApiError) => e.code === 'TIMEOUT')
    const controller = new AbortController()
    const pending = http.get('/x', { signal: controller.signal, timeoutMs: 5000 })
    controller.abort()
    await assert.rejects(pending, (e: ApiError) => e.code === 'ABORTED')
  })
})

describe('expired access token (401 TOKEN_EXPIRED)', () => {
  const refreshed = (token: string): Reply => ok({ access_token: token, token_type: 'Bearer' })

  it('refreshes once with the cookie, then retries the request once with the new token', async () => {
    const s = server([fail(401, 'TOKEN_EXPIRED'), refreshed('tok-2'), ok({ user: 1 })])
    const http = createHttpClient({ baseUrl: BASE, fetch: s.fetch })
    http.setToken('tok-1')
    assert.deepEqual(await http.get('/auth/me'), { user: 1 })
    assert.deepEqual(s.calls.map((c) => `${c.method} ${c.url.replace(BASE, '')}`), ['GET /auth/me', 'POST /auth/refresh', 'GET /auth/me'])
    const refresh = s.calls[1]
    assert.equal(refresh.body, '{}')
    assert.equal(refresh.credentials, 'include')
    assert.equal(refresh.headers.Authorization, undefined) // the cookie is the credential, not the dead token
    assert.equal(s.calls[2].headers.Authorization, 'Bearer tok-2')
    assert.equal(http.getToken(), 'tok-2')
  })

  it('retries only ONCE: a second TOKEN_EXPIRED is an error, with no second refresh', async () => {
    const s = server([fail(401, 'TOKEN_EXPIRED'), refreshed('tok-2'), fail(401, 'TOKEN_EXPIRED')])
    const http = createHttpClient({ baseUrl: BASE, fetch: s.fetch })
    http.setToken('tok-1')
    await assert.rejects(http.get('/cases'), (e: ApiError) => e.kind === 'session_expired')
    assert.equal(s.calls.length, 3)
  })

  it('requests that expire together share ONE refresh (the refresh token rotates)', async () => {
    let refreshes = 0
    const s = server([], ok())
    const script = (call: Call): Reply => {
      if (call.url.endsWith('/auth/refresh')) {
        refreshes++
        return refreshed('tok-2')
      }
      return call.headers.Authorization === 'Bearer tok-2' ? ok({ fine: true }) : fail(401, 'TOKEN_EXPIRED')
    }
    const fetch = async (url: string, init?: RequestInit) => {
      const call: Call = { url, method: init?.method ?? 'GET', headers: { ...(init?.headers as Record<string, string>) }, body: undefined }
      await new Promise((r) => setTimeout(r, 5))
      const r = script(call)
      return new Response(JSON.stringify(r.json), { status: r.status ?? 200 })
    }
    void s
    const http = createHttpClient({ baseUrl: BASE, fetch })
    http.setToken('tok-1')
    const results = await Promise.all([http.get('/cases'), http.get('/tasks'), http.get('/submissions')])
    assert.deepEqual(results, [{ fine: true }, { fine: true }, { fine: true }])
    assert.equal(refreshes, 1)
  })

  it('if the token was already replaced while the request was in flight, it just retries', async () => {
    const s = server([], ok())
    let first = true
    const http = createHttpClient({
      baseUrl: BASE,
      fetch: async (url, init) => {
        s.calls.push({ url, method: init?.method ?? 'GET', headers: { ...(init?.headers as Record<string, string>) }, body: undefined })
        if (first) {
          first = false
          http.setToken('tok-2') // another request refreshed meanwhile
          return new Response(JSON.stringify(fail(401, 'TOKEN_EXPIRED').json), { status: 401 })
        }
        return new Response(JSON.stringify({ success: true, data: 'ok' }), { status: 200 })
      },
    })
    http.setToken('tok-1')
    assert.equal(await http.get('/cases'), 'ok')
    assert.deepEqual(s.calls.map((c) => c.url.replace(BASE, '')), ['/cases', '/cases'])
  })

  it('when the refresh is refused the session is over: token dropped, onSessionExpired runs', async () => {
    let told: ApiError | undefined
    const s = server([fail(401, 'TOKEN_EXPIRED'), fail(401, 'SESSION_EXPIRED', 'You are not logged in.')])
    const http = createHttpClient({ baseUrl: BASE, fetch: s.fetch, onSessionExpired: (e) => (told = e) })
    http.setToken('tok-1')
    await assert.rejects(http.get('/cases'), (e: ApiError) => e.code === 'SESSION_EXPIRED')
    assert.equal(http.getToken(), null)
    assert.equal(told?.code, 'SESSION_EXPIRED')
  })

  it('a 503 on refresh keeps the token and the session (try again)', async () => {
    let told = false
    const s = server([fail(401, 'TOKEN_EXPIRED'), fail(503, 'EXTERNAL_SERVICE_ERROR')])
    const http = createHttpClient({ baseUrl: BASE, fetch: s.fetch, onSessionExpired: () => (told = true) })
    http.setToken('tok-1')
    await assert.rejects(http.get('/cases'), (e: ApiError) => e.kind === 'unavailable')
    assert.equal(http.getToken(), 'tok-1')
    assert.equal(told, false)
  })

  it('other 401s never trigger a refresh (wrong password, bad token)', async () => {
    const s = server([fail(401, 'INVALID_CREDENTIALS'), fail(401, 'INVALID_TOKEN')])
    const http = createHttpClient({ baseUrl: BASE, fetch: s.fetch })
    await assert.rejects(http.post('/auth/login', { email: 'a@b.c', password: 'x' }))
    await assert.rejects(http.get('/auth/me'))
    assert.equal(s.calls.length, 2)
  })

  it('refresh() restores a session: the token comes from the cookie, nothing is sent but {}', async () => {
    const s = server([refreshed('tok-9')])
    const http = createHttpClient({ baseUrl: BASE, fetch: s.fetch })
    assert.equal(await http.refresh(), 'tok-9')
    assert.equal(http.getToken(), 'tok-9')
    assert.deepEqual([s.calls[0].method, s.calls[0].body, s.calls[0].credentials], ['POST', '{}', 'include'])
  })
})

describe('Idempotency-Key', () => {
  it('is added on the documented operations only, as a valid key', async () => {
    const s = server([])
    const http = createHttpClient({ baseUrl: BASE, fetch: s.fetch })
    await http.post('/cases', { title: 'x' })
    await http.post('/public/submissions', {})
    await http.post('/cases/abc/notes', {})
    await http.post('/auth/login', {})
    await http.post('/cases/abc', {})
    await http.get('/cases')
    const keys = s.calls.map((c) => c.headers['Idempotency-Key'])
    assert.ok(keys.slice(0, 3).every((k) => k && isValidIdempotencyKey(k)))
    assert.deepEqual(keys.slice(3), [undefined, undefined, undefined])
    assert.equal(new Set(keys.slice(0, 3)).size, 3)
  })

  it('uses the caller\'s key (one per form), and none when told false', async () => {
    const s = server([])
    const http = createHttpClient({ baseUrl: BASE, fetch: s.fetch })
    await http.post('/cases', {}, { idempotencyKey: 'form-key-0123456789' })
    await http.post('/cases', {}, { idempotencyKey: false })
    assert.equal(s.calls[0].headers['Idempotency-Key'], 'form-key-0123456789')
    assert.equal(s.calls[1].headers['Idempotency-Key'], undefined)
  })

  it('409 IDEMPOTENCY_IN_PROGRESS: waits Retry-After, asks again with the SAME key, gives up after two waits', async () => {
    const waits: number[] = []
    const busy = fail(409, 'IDEMPOTENCY_IN_PROGRESS', 'busy', { headers: { 'Retry-After': '3' } })
    const s = server([busy, busy, ok({ done: 1 })])
    const http = createHttpClient({ baseUrl: BASE, fetch: s.fetch, sleep: async (ms) => void waits.push(ms) })
    assert.deepEqual(await http.post('/cases', {}), { done: 1 })
    assert.deepEqual(waits, [3000, 3000])
    assert.equal(new Set(s.calls.map((c) => c.headers['Idempotency-Key'])).size, 1)

    const s2 = server([busy, busy, busy])
    const http2 = createHttpClient({ baseUrl: BASE, fetch: s2.fetch, sleep: noSleep })
    await assert.rejects(http2.post('/cases', {}), (e: ApiError) => e.kind === 'idempotency_in_progress')
    assert.equal(s2.calls.length, 3)
  })

  it('422 IDEMPOTENCY_KEY_REUSED is not retried', async () => {
    const s = server([fail(422, 'IDEMPOTENCY_KEY_REUSED')])
    const http = createHttpClient({ baseUrl: BASE, fetch: s.fetch, sleep: noSleep })
    await assert.rejects(http.post('/cases', {}), (e: ApiError) => e.kind === 'idempotency_key_reused')
    assert.equal(s.calls.length, 1)
  })

  it('a lost answer: with a key the request is sent again ONCE with the same key; without one it is not', async () => {
    const s = server([{ network: true }, ok({ made: 1 })])
    const http = createHttpClient({ baseUrl: BASE, fetch: s.fetch, sleep: noSleep })
    assert.deepEqual(await http.post('/cases', {}), { made: 1 })
    assert.equal(s.calls[0].headers['Idempotency-Key'], s.calls[1].headers['Idempotency-Key'])

    const twice = server([{ network: true }, { network: true }, ok()])
    const http2 = createHttpClient({ baseUrl: BASE, fetch: twice.fetch, sleep: noSleep })
    await assert.rejects(http2.post('/cases', {}), (e: ApiError) => e.kind === 'network')
    assert.equal(twice.calls.length, 2)

    const plain = server([{ network: true }, ok()])
    const http3 = createHttpClient({ baseUrl: BASE, fetch: plain.fetch, sleep: noSleep })
    await assert.rejects(http3.post('/auth/login', {}), (e: ApiError) => e.kind === 'network')
    assert.equal(plain.calls.length, 1)
  })
})
