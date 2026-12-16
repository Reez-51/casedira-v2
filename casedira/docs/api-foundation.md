# API foundation (Session 1)

How the app talks to the CaseDira backend, what the backend promises, and what was found when it was checked. Source of truth for the contract: the backend's OpenAPI document (`<api origin>/openapi.json`, Swagger UI at `/docs/`). Checked 2026-12-16 against 52 paths / 64 operations. Test results and history: [progress-log.md](progress-log.md).

## 1. The pieces (`src/http/`)

| File | What it is | Tested by |
|---|---|---|
| `resolveConfig.ts` | Pure: env variables to the API address and Turnstile key, plus a list of configuration mistakes. | `tests/httpParts.test.ts` |
| `config.ts` | The only place that reads `import.meta.env`. Exports `API_BASE_URL`, `TURNSTILE_SITE_KEY`, `CONFIG_ISSUES`. | built and run (browser probes) |
| `errors.ts` | `ApiError`, the error `kind`s, `describeFailure()` (the message for a person), `fieldErrors()`. | `httpParts`, `httpClient` |
| `idempotency.ts` | Which operations take `Idempotency-Key`, key generation, `createIdempotencyKeeper()`. | `httpParts`, `httpClient` |
| `query.ts` | `buildQuery()`: query strings without empty values. | `httpParts` |
| `client.ts` | `createHttpClient()`: the one HTTP client (see section 2). Given its `fetch`, so tests use a fake server. | `tests/httpClient.test.ts` |
| `files.ts` | Upload rules of the three upload endpoints, `declareFiles()`, `uploadToSignedUrl()`, `uploadAll()`. | `tests/httpFiles.test.ts` |
| `download.ts` | `getFileLink()`: asks the API for the 5-minute link and refuses one that is not https. | `httpFiles` (link part) |
| `openFileLink.ts` | `openFileLink()`: opens that link (needs the DOM, so it is kept apart: the tests are type-checked without DOM types). | browser only; not unit-tested |
| `index.ts` | Builds the `http` singleton for the configured API and re-exports everything. Import from `'../http'`. | built and run |

`src/api.ts` is now only the typed calls (`login`, `getCases`, ...) and the mapping to screen shapes; it calls `http.*`. `src/store/baseQuery.ts` (RTK Query, unused by the UI) uses the same `API_BASE_URL`.

## 2. What the client does

```ts
import { http, ApiError, fieldErrors, createIdempotencyKeeper } from '../http'

const cases = await http.get<{ cases: Case[] }>('/cases', { query: { page: 2, urgent: true } })
await http.patch(`/cases/${id}`, { title: 'New title' })
await http.put(`/cases/${id}/assignments`, { /* body per the OpenAPI schema */ })
await http.delete(`/cases/${id}/parties/${partyId}`)

const keys = createIdempotencyKeeper()          // one per form
try {
  await http.post('/cases', body, { idempotencyKey: keys.current() })
  keys.done()                                    // success: the next submit is a new thing
} catch (e) {
  if (e instanceof ApiError && e.kind === 'validation') showFieldErrors(fieldErrors(e))
  else showToast(e instanceof Error ? e.message : 'Something went wrong.')
}
```

| Concern | Behaviour | Source |
|---|---|---|
| Format | JSON in and out. POST, PUT and PATCH always send a body (`{}` when there is none); DELETE sends none. `Accept: application/json`. | "Send `Content-Type: application/json` on every POST, with a body" |
| Envelope | `{ success: true, data }` is unwrapped to `data`; `{ success: false, error }` becomes an `ApiError`. A reply with no envelope (`/health`) is returned as is. A web page where JSON should be is `INVALID_RESPONSE` (the usual sign of a wrong API address). | Conventions |
| Credentials | `credentials: 'include'` on every call (the refresh cookie `csd_refresh` is httpOnly and scoped to `/api/v1/auth`). The access token is sent as `Authorization: Bearer` and held **in memory only**. | "Signing in" |
| Caching | `cache: 'no-store'` on every call by default: the answers hold personal data about people asking for legal help. Only `GET /public/focus-areas` is meant to be cached (the server sends `public, max-age=60`); pass `cache: 'default'` for it. | "Responses that contain tokens or personal data are sent with `Cache-Control: no-store`" |
| Expired token | `401 TOKEN_EXPIRED`: one `POST /auth/refresh` (body `{}`, cookie), shared by every request that expired at the same moment because the refresh token **rotates**; then the request is retried **once**. A second `TOKEN_EXPIRED` is an error, not another refresh. If another request already replaced the token, it just retries. | "When a call returns 401 with code TOKEN_EXPIRED, call POST /auth/refresh once and retry" |
| Session over | Refresh answers `401 SESSION_EXPIRED` or `403`: the token is dropped and `onSessionExpired` runs. `503` or no network keeps the session (try again). | `POST /auth/refresh` description |
| Idempotency | An `Idempotency-Key` (a UUID) is added to the 16 documented POSTs if the caller gave none. `409 IDEMPOTENCY_IN_PROGRESS`: wait `Retry-After` (1 to 10 s), retry the **same** key, at most twice. A keyed request whose answer was lost (no response) is sent once more with the same key. `422 IDEMPOTENCY_KEY_REUSED` is never retried. Requests without a key are never retried. | `components.parameters.IdempotencyKey` |
| Timeout / cancel | 30 s by default (`timeoutMs`), and the caller's `AbortSignal`. Codes `TIMEOUT` and `ABORTED`. | |
| Rate limit | `429 RATE_LIMIT_EXCEEDED`: not retried; `error.retryAfterSeconds` (from `Retry-After`, which the API exposes to browsers) and a message with the wait. | "Rate limits" |

### Error kinds

`ApiError.kind` is what the UI switches on (never the message); `code` is the server's code.

| kind | When | Message shown |
|---|---|---|
| `network` | no answer: offline, DNS, **blocked by CORS**, server down | We can't reach the server. Check your connection and try again. (a console hint explains CORS) |
| `timeout`, `aborted` | | The server took too long to answer / The request was cancelled. |
| `invalid_response` | not the JSON the API sends | The server's answer could not be read... pointed at the wrong server |
| `unauthenticated` | 401 (`UNAUTHORIZED`, `INVALID_TOKEN`, `INVALID_CREDENTIALS`) | the server's text for a wrong password; otherwise "Please sign in to continue." |
| `session_expired` | `SESSION_EXPIRED`, `TOKEN_EXPIRED` after the one retry | Your session has ended. Please sign in again. |
| `forbidden` | 403: `INSUFFICIENT_PERMISSIONS`, `FORBIDDEN`, `ACCOUNT_SUSPENDED`, `ACCOUNT_PENDING`; `FORBIDDEN "Origin not allowed"` | per code; the origin case says "This website isn't allowed to use the CaseDira server." |
| `not_found` | 404 (`NOT_FOUND`: also "you may not see it") | We couldn't find that. It may have been removed, or you may not have access to it. |
| `validation` | 400 (`VALIDATION_ERROR` with `details: [{ field, message }]`, `INVALID_INPUT`) | the first field's message; `fieldErrors(e)` has all of them |
| `conflict` | 409 `CONFLICT`, `ALREADY_EXISTS` | the server's explanation (it is written for people) |
| `idempotency_in_progress` | 409 `IDEMPOTENCY_IN_PROGRESS` | (retried by the client; only seen after two waits) |
| `idempotency_key_reused` | **422** `IDEMPOTENCY_KEY_REUSED` | This request was already used with different details. Reload the form and try again. |
| `payload_too_large` | 413: JSON body over 1 MB (`POST /public/submissions`, `/public/applications`) | That is too large to send (over 1 MB of text)... |
| `rate_limited` | 429 | Too many attempts. Try again in N seconds/minutes. |
| `unavailable` | 503 `EXTERNAL_SERVICE_ERROR` | A service CaseDira depends on is temporarily unavailable. |
| `server` | other 5xx | Something went wrong on our side. |
| `upload` | the storage service refused or lost a file (`UPLOAD_FAILED`, `UPLOAD_MISMATCH`) | |

**422 in this API is never a form-validation error.** All 16 uses of 422 in the document are `IDEMPOTENCY_KEY_REUSED`; form mistakes are `400 VALIDATION_ERROR`.

### The 16 operations that take `Idempotency-Key`

`POST /staff/paralegals`, `/staff/supervisors`, `/staff/{id}/resend-invite`, `/focus-areas`, `/public/applications/uploads`, `/public/applications`, `/applications/{id}/invite`, `/cases`, `/submissions/{id}/convert`, `/cases/{id}/notes`, `/cases/{id}/parties`, `/cases/{id}/documents/uploads`, `/cases/{id}/documents`, `/cases/{id}/tasks`, `/public/submissions/uploads`, `/public/submissions`.

Rules of the header: a fresh random key (16 to 128 characters of `A-Za-z0-9_:.-`) per thing the person wants done; the **same** key on every retry (a double click, a timeout, a lost answer, **and a resubmit after fixing a validation error**, because only a **successful** answer is remembered); a different request with a used key is `422`; remembered for 1 hour (public forms) or 24 hours (staff). In the UI, hold one `createIdempotencyKeeper()` per form, send `keys.current()`, call `keys.done()` after success.

## 3. Files

Uploads are three steps. Nothing is stored until step 3.

1. `POST .../uploads` declares the files (`name`, `kind`, `mime_type` with **no parameters**, exact `size_bytes`). The answer has one single-use link per file, valid 2 hours, in the order declared.
2. `PUT <upload.url>` the raw file with `Content-Type` exactly `upload.content_type` and **nothing else**. This goes to the storage service, not the API: `uploadToSignedUrl()` sends no cookies and no `Authorization`, refuses a link that is not https, and checks the size against the ticket.
3. `POST ...` registers the files, sending each `path` back unchanged (`/public/submissions`, `/public/applications`, `/cases/{id}/documents`).

| Profile | Endpoint | Files | Size | Types |
|---|---|---|---|---|
| `submission` | `POST /public/submissions/uploads` | 1 to 10, 50 MB together | documents and images 10 MB each, voice notes 25 MB (up to 2 h) | PDF, Word (doc, docx), text; JPEG, PNG, WebP, HEIC, HEIF; MP3, MP4/M4A, WebM, WAV, OGG |
| `application` | `POST /public/applications/uploads` | 1 to 5, 30 MB together, **exactly one `cv`** (others `certificate` or `other`) | 10 MB each | PDF, Word, JPEG, PNG, WebP, HEIC, HEIF |
| `caseDocument` | `POST /cases/{id}/documents/uploads` | 1 to 10 | documents and images 25 MB each, audio 50 MB | as `submission`, plus Excel (xls, xlsx) |

`declareFiles(profile, files, options)` checks all of this before anything is sent and returns plain-language `problems`. It strips mime parameters (`audio/webm;codecs=opus` becomes `audio/webm`) and falls back to the file extension when the browser gives no type (HEIC often).

Downloads are two steps: `GET .../link` (`/submissions/{id}/files/{fileId}/link`, `/applications/{id}/files/{fileId}/link`, `/cases/{id}/documents/{docId}/link`) answers `{ url, expires_in_seconds: 300 }` plus the file record; then the browser opens the URL. `getFileLink()` refuses a URL that is not https. **Never store the link**; ask again when it expires.

## 4. Configuration

| Variable | Default | Notes |
|---|---|---|
| `VITE_API_BASE_URL` | `https://csd-server-production.up.railway.app/api/v1` | Absolute, or a path such as `/api/v1` when the host forwards it. All documented routes are under `/api/v1` except the health checks at the server root (`/health`, `/health/detailed`). |
| `VITE_TURNSTILE_SITE_KEY` | a built-in key | Public by design. Cloudflare binds a key to hostnames: the production hostname must be allowed on it. |
| `VITE_USE_MOCK` | | Does nothing since the mock backend was removed. The config check says so if it is `true` (it is in the local `.env.local`). |

`VITE_` variables are baked into the bundle at **build** time: changing one on Vercel needs a redeploy. They are public; nothing secret belongs in them. `resolveConfig()` reports: a base that is not an absolute URL or a path (error); `http:` in a production build (error: mixed content); an absolute base with no path (warning: routes would 404); a path-only base in production (warning: needs a host rewrite or every call returns the website's own page); the built-in Turnstile key in production (warning). They appear as `[CaseDira config]` messages in the browser console.

## 5. CORS: what was found (2026-12-16)

The API answers only the websites on an allowed-origins list. Any other origin gets `403 {"code":"FORBIDDEN","message":"Origin not allowed"}` on a normal call and on the preflight, with no `Access-Control-Allow-Origin`, so a browser shows it as a failed request.

Checked from a terminal with an `Origin` header (GET `/public/focus-areas` and the preflight for `POST /auth/login` with `content-type, authorization, idempotency-key`):

| Origin | GET | Preflight |
|---|---|---|
| `http://localhost:5173` (Vite dev server) | 403 | 403 |
| `http://127.0.0.1:5173` | 403 | 403 |
| `http://localhost:4173` (Vite preview) | 403 | 403 |
| `http://localhost:3000` | 403 | 403 |
| `https://casedira-v2.vercel.app` (a guess from the repository name) | 403 | 403 |
| `https://example.invalid` (a control that must be refused) | 403 | 403 |
| no `Origin` header (curl, Node) | 200 | |

What this means:

- **Local development against the real API cannot work from a browser** unless `http://localhost:5173` is added to the server's allowed origins (a setting on the Railway deployment; it is not something the frontend can change). The browser reports this as `NETWORK_ERROR`; the client logs a console hint.
- **The deployed site's real origin was not known to me**, so I could not test it. It must be on the list too. `npm run check:api -- --origin https://<your-vercel-domain>` tests it.
- When the origin is allowed, the server sends `Access-Control-Allow-Credentials: true`, `Vary: Origin` and `Access-Control-Expose-Headers: Retry-After, Idempotent-Replayed` (so the browser can read both). Other headers (`RateLimit-*`) are not exposed to browser code.
- **Cookies across sites.** The refresh cookie is set by the Railway host. If the app is on another domain (Vercel), the cookie is a third-party cookie. Safari blocks those by default, so a session would not survive a reload on iPhones, which field paralegals use. The robust fix is to serve the API from the app's own domain: a Vercel rewrite from `/api/v1/*` to the Railway server, with `VITE_API_BASE_URL=/api/v1`. The allowed-origins list still applies (a browser adds `Origin` to POSTs even on the same site). Not applied yet: see the next section.

## 6. The Vercel build failure

**Cause, reproduced:** three commits in the history do not pass `tsc -b`, and `npm run build` is `tsc -b && vite build`, so the build stops before Vite runs:

| Commit | Errors |
|---|---|
| `28baa54` casedira-v2.0 | `src/api.ts(452)`: TS6133 `'patch' is declared but its value is never read`; `src/api.ts(585)`: TS2345 `CaseFilters` is not assignable to `Record<string, string \| number \| boolean \| undefined>`; `src/state/AppContext.ts(4)`: TS6196 `'AuthSession' is declared but never used` |
| `8684903` casedira-v2.1 | TS6133 `'patch'` (`src/api.ts(452)`) |
| `b97b866` casedira-v3.0 (brand colours) | TS6133 `'patch'` (`src/api.ts(452)`) |

`noUnusedLocals` makes an unused helper a compile error. This is the line the project owner pointed at ("api.ts line 456"). It was fixed in `b3fa2fe` (casedira-v3.1), and the later routing commit is clean.

**Current state:** `1c98eac` (the latest commit, equal to `origin/main`), exported with `git archive` into an empty folder, then `npm ci` and `npm run build`, **succeeds** on Node 26 and on Node 22.24, with no environment variables. So if Vercel still fails on `1c98eac`, the cause is the project's settings, not the code. I could not see the Vercel dashboard or its build log, so I cannot say which. The candidates, in order of likelihood:

1. **Root Directory.** The repository root has no `package.json`; the app is in `casedira/`. Vercel's project setting "Root Directory" must be `casedira`, with the Vite preset, build command `npm run build`, output `dist`.
2. **Node.js version.** Vite 8 needs Node 20.19+ or 22.12+; the ESLint packages need 20.19+, 22.13+ or 24+. A project still on Node 18 fails. `package.json` has no `engines` field, so the dashboard setting decides. Recommended: Node 22.x in the dashboard, and `"engines": { "node": "22.x" }` in `package.json`.
3. **A build of an old commit.** A redeploy of one of the three commits above fails exactly as shown.

Paste the failing log if the failure is not one of these.

**Not a build failure, but will break the deployed site** (to do in Session 10, with the user's confirmation of the hosting setup):

- No rewrite for single-page-app routes: a refresh on `/cases/...` is a 404 from Vercel.
- The API base and the allowed-origins list (section 5), and the cookie issue.
- A proposed `vercel.json` (not applied):

```json
{
  "rewrites": [
    { "source": "/api/v1/:path*", "destination": "https://csd-server-production.up.railway.app/api/v1/:path*" },
    { "source": "/(.*)", "destination": "/index.html" }
  ]
}
```

(Vercel serves real files first, so the second rule only catches app routes.) With it, set `VITE_API_BASE_URL=/api/v1` for production.

## 7. What was verified live, and what was not

See the table in [progress-log.md](progress-log.md#session-1-api-foundation). In short: the error contract (400, 401, 403, 404), reachability, the public cache header, and CORS were checked against the real server with the app's own client; sign-in, `no-store` on private data, cookie attributes, uploads, downloads, idempotency replays, `409`, `422` and `429` were **not** (they need an account, a CAPTCHA token or would create or hammer real data) and are covered by unit tests with a fake server instead. `npm run check:api -- --auth` runs the account part when an account is available.
