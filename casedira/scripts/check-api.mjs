// Checks the CaseDira API from a terminal: reachability, the error contract, CORS for the origins the
// app is served from, and (with an account) sign-in, no-store caching and the refresh cookie.
//
//   npm run check:api
//   npm run check:api -- --base https://host/api/v1 --origin https://my-app.vercel.app --origin http://localhost:5173
//   CASEDIRA_EMAIL=me@example.org CASEDIRA_PASSWORD=... npm run check:api -- --auth     (account checks)
//   npm run check:api -- --probe-login        (also makes ONE wrong-password attempt; the API allows 5 per 15 minutes)
//
// It only reads, except for the optional probes above. It never creates cases, submissions or accounts.
// The password is read from the environment only (never from an argument, which shows in process lists).
// Needs Node 22.18+ (it imports the app's own client, written in TypeScript).
import { createHttpClient, isNoStore } from '../src/http/client.ts'
import { ApiError } from '../src/http/errors.ts'
import { RAILWAY_API_BASE } from '../src/http/resolveConfig.ts'

const args = process.argv.slice(2)
const flag = (name) => args.includes(`--${name}`)
const values = (name) => args.flatMap((a, i) => (a === `--${name}` && args[i + 1] ? [args[i + 1]] : []))

const base = (values('base')[0] ?? process.env.VITE_API_BASE_URL ?? RAILWAY_API_BASE).replace(/\/+$/, '')
const origins = values('origin').length ? values('origin') : ['http://localhost:5173']
const apiOrigin = new URL(base).origin
const rows = []
const note = (status, name, detail = '') => {
  rows.push(status)
  console.log(`${status.padEnd(4)}  ${name}${detail ? `\n        ${detail}` : ''}`)
}
const pass = (name, detail) => note('PASS', name, detail)
const fail = (name, detail) => note('FAIL', name, detail)
const skip = (name, detail) => note('SKIP', name, detail)
const check = (ok, name, detail) => (ok ? pass(name, ok === true ? '' : detail) : fail(name, detail))

const http = createHttpClient({ baseUrl: base, timeoutMs: 20_000 })
/** Run a call that must fail with an ApiError; returns it. */
const expectError = async (name, call) => {
  try {
    await call()
  } catch (error) {
    if (error instanceof ApiError) return error
    fail(name, `threw something that is not an ApiError: ${error}`)
    return null
  }
  fail(name, 'the call succeeded but was expected to fail')
  return null
}

console.log(`API: ${base}\n`)

/* ---- reachability ---- */
try {
  const res = await fetch(`${apiOrigin}/health`)
  const body = await res.json().catch(() => null)
  check(res.status === 200 && body?.status === 'ok', 'GET /health (server root, outside /api/v1)', `status ${res.status}`)
} catch (error) {
  fail('GET /health', `unreachable: ${error.message}`)
}

/* ---- a public read, and its caching ---- */
try {
  const { data, status, headers } = await http.requestFull('GET', '/public/focus-areas', { auth: false, cache: 'default' })
  check(status === 200 && Array.isArray(data?.focus_areas), 'GET /public/focus-areas answers { focus_areas: [] }', `${data?.focus_areas?.length ?? '?'} focus areas`)
  const cc = headers.get('cache-control') ?? ''
  check(/max-age/.test(cc), 'public focus areas may be cached for a minute', `Cache-Control: ${cc || '(none)'}`)
} catch (error) {
  fail('GET /public/focus-areas', error.message)
}

/* ---- the error contract, through the app's own client ---- */
{
  const e = await expectError('401 without a token', () => http.get('/cases'))
  if (e) check(e.status === 401 && e.code === 'UNAUTHORIZED' && e.kind === 'unauthenticated', 'GET /cases without a token is 401 UNAUTHORIZED', `${e.status} ${e.code}`)
}
{
  const e = await expectError('401 bad token', async () => {
    http.setToken('not.a.jwt')
    try {
      await http.get('/auth/me')
    } finally {
      http.setToken(null)
    }
  })
  if (e) check(e.status === 401 && e.code === 'INVALID_TOKEN', 'a malformed token is 401 INVALID_TOKEN (no refresh is attempted)', `${e.status} ${e.code}`)
}
{
  const e = await expectError('404', () => http.get('/no-such-route'))
  if (e) check(e.status === 404 && e.code === 'NOT_FOUND' && e.kind === 'not_found', 'an unknown route is 404 NOT_FOUND', `${e.status} ${e.code}`)
}
{
  const e = await expectError('400', () => http.post('/auth/login', {}))
  if (e) {
    const fields = Array.isArray(e.details) ? e.details.map((d) => d.field).sort() : []
    check(e.status === 400 && e.code === 'VALIDATION_ERROR' && fields.join() === 'email,password', 'POST /auth/login {} is 400 VALIDATION_ERROR with a detail per field', `${e.status} ${e.code} [${fields}]`)
  }
}
{
  const e = await expectError('refresh without a cookie', () => http.refresh())
  if (e) check(e.status === 401 && e.code === 'SESSION_EXPIRED', 'POST /auth/refresh without a cookie is 401 SESSION_EXPIRED', `${e.status} ${e.code}`)
}
{
  // The invitation endpoint is public. These two requests change nothing: an empty body is refused
  // field by field, and a made-up token (128 random bits, so it cannot be a real invitation) is refused
  // as invalid. The wording of the 2nd is the API's way of saying "invalid, used or expired".
  const e = await expectError('accept-invite {}', () => http.post('/auth/accept-invite', {}))
  if (e) {
    const fields = Array.isArray(e.details) ? e.details.map((d) => d.field).sort() : []
    check(e.status === 400 && e.code === 'VALIDATION_ERROR' && fields.join() === 'new_password,token', 'POST /auth/accept-invite {} is 400 VALIDATION_ERROR (token, new_password)', `${e.status} ${e.code} [${fields}]`)
  }
}
{
  const token = Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('')
  const e = await expectError('accept-invite unknown token', () => http.post('/auth/accept-invite', { token, new_password: 'Check-Api-Only-1!x' }))
  if (e) check(e.status === 400 && e.code === 'INVALID_TOKEN', 'POST /auth/accept-invite with an unknown token is 400 INVALID_TOKEN', `${e.status} ${e.code}`)
}
if (flag('probe-login')) {
  const e = await expectError('wrong password', () => http.post('/auth/login', { email: 'nobody@example.com', password: 'not-a-real-password' }))
  if (e) check(e.status === 401 && e.code === 'INVALID_CREDENTIALS', 'a wrong password is 401 INVALID_CREDENTIALS', `${e.status} ${e.code}`)
} else {
  skip('wrong-password probe', 'add --probe-login (it uses one of the 5 failed attempts allowed per 15 minutes)')
}

/* ---- CORS: which websites may call the API from a browser ---- */
for (const origin of origins) {
  try {
    const get = await fetch(`${base}/public/focus-areas`, { headers: { Origin: origin } })
    const pre = await fetch(`${base}/auth/login`, {
      method: 'OPTIONS',
      headers: {
        Origin: origin,
        'Access-Control-Request-Method': 'POST',
        'Access-Control-Request-Headers': 'content-type,authorization,idempotency-key',
      },
    })
    const allowed = pre.headers.get('access-control-allow-origin')
    const headersOk = ['content-type', 'authorization', 'idempotency-key'].every((h) => (pre.headers.get('access-control-allow-headers') ?? '').toLowerCase().includes(h))
    const credentials = pre.headers.get('access-control-allow-credentials') === 'true'
    check(
      get.status === 200 && pre.status < 300 && allowed === origin && credentials && headersOk,
      `CORS: a browser at ${origin} may call the API with cookies`,
      `GET ${get.status}, preflight ${pre.status}, Allow-Origin=${allowed ?? '(none)'}, Allow-Credentials=${credentials}, headers ok=${headersOk}` +
        (get.status === 403 ? '  -> the origin is not in the server\'s allowed list' : ''),
    )
  } catch (error) {
    fail(`CORS for ${origin}`, error.message)
  }
}

/* ---- with an account: tokens, no-store, the refresh cookie ---- */
if (flag('auth')) {
  const email = process.env.CASEDIRA_EMAIL
  const password = process.env.CASEDIRA_PASSWORD
  if (!email || !password) {
    fail('account checks', 'set CASEDIRA_EMAIL and CASEDIRA_PASSWORD in the environment')
  } else {
    try {
      const login = await fetch(`${base}/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password }) })
      const body = await login.json()
      check(login.status === 200 && !!body?.data?.access_token, 'POST /auth/login signs in', `status ${login.status}`)
      check(isNoStore(login.headers), 'the login answer (it holds a token) is Cache-Control: no-store', `Cache-Control: ${login.headers.get('cache-control') ?? '(none)'}`)
      const cookie = (login.headers.getSetCookie?.() ?? []).find((c) => c.startsWith('csd_refresh='))
      check(!!cookie, 'login sets the csd_refresh cookie')
      if (cookie) {
        const attrs = cookie.toLowerCase()
        check(attrs.includes('httponly'), 'the refresh cookie is HttpOnly (JavaScript cannot read it)')
        check(attrs.includes('secure'), 'the refresh cookie is Secure')
        check(/path=\/api\/v1\/auth/.test(attrs), 'the refresh cookie is scoped to /api/v1/auth', cookie.replace(/csd_refresh=[^;]*/, 'csd_refresh=<hidden>'))
        const sameSite = /samesite=(\w+)/.exec(attrs)?.[1]
        console.log(`        SameSite=${sameSite ?? '(not set)'} ${sameSite === 'none' ? '(works cross-site, but browsers that block third-party cookies will not send it from another domain)' : sameSite === 'strict' || sameSite === 'lax' ? '(only sent when the app and the API share a site: serve the API from the app\'s own domain)' : ''}`)
      }
      const token = body?.data?.access_token
      http.setToken(token)
      for (const path of ['/auth/me', '/cases?limit=1', '/tasks?limit=1']) {
        const r = await http.requestFull('GET', path.split('?')[0], { query: Object.fromEntries(new URLSearchParams(path.split('?')[1] ?? '')) })
        check(isNoStore(r.headers), `GET ${path} is Cache-Control: no-store`, `Cache-Control: ${r.headers.get('cache-control') ?? '(none)'}`)
      }
      const me = await http.get('/auth/me')
      const granted = Object.entries(me.user?.permissions ?? {}).filter(([, v]) => v === true).map(([k]) => k)
      check(typeof me.user?.id === 'string', 'GET /auth/me returns the profile', `${me.user?.role}, permissions granted: ${granted.length}`)
      if (cookie) {
        const refreshed = await fetch(`${base}/auth/refresh`, { method: 'POST', headers: { 'Content-Type': 'application/json', Cookie: cookie.split(';')[0] }, body: '{}' })
        const rb = await refreshed.json().catch(() => null)
        check(refreshed.status === 200 && !!rb?.data?.access_token, 'POST /auth/refresh with the cookie returns a new access token', `status ${refreshed.status}`)
        const rotated = (refreshed.headers.getSetCookie?.() ?? []).some((c) => c.startsWith('csd_refresh=') && c.split(';')[0] !== cookie.split(';')[0])
        check(rotated, 'the refresh token rotates (a new cookie is set)')
      }
      const out = await fetch(`${base}/auth/logout`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: '{}' })
      check(out.status === 200, 'POST /auth/logout succeeds', `status ${out.status}`)
    } catch (error) {
      fail('account checks', error instanceof ApiError ? `${error.status} ${error.code}: ${error.message}` : String(error))
    }
  }
} else {
  skip('account checks (sign-in, no-store on private data, the refresh cookie)', 'needs an account: see the usage at the top of this file')
}

const failed = rows.filter((r) => r === 'FAIL').length
console.log(`\n${rows.filter((r) => r === 'PASS').length} passed, ${failed} failed, ${rows.filter((r) => r === 'SKIP').length} skipped`)
process.exit(failed ? 1 : 0)
