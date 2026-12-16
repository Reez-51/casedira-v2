# CaseDira progress log

Newest first. Plan and requirements: [implementation-plan.md](implementation-plan.md). Contract and findings: [api-foundation.md](api-foundation.md).

---

## Session 1: API foundation (2026-12-16)

**Verdict: complete in code and unit-tested; live verification is partial; two items need the project owner.** Details below. Nothing here is claimed as tested unless the "Tests" table says so.

### Files created

| File | Purpose |
|---|---|
| `casedira/src/http/resolveConfig.ts` | pure: env variables to API address, Turnstile key and a list of configuration mistakes |
| `casedira/src/http/config.ts` | the one place that reads `import.meta.env` |
| `casedira/src/http/client.ts` | the HTTP client (see api-foundation.md section 2) |
| `casedira/src/http/errors.ts` | `ApiError`, error kinds, messages for people, `fieldErrors` |
| `casedira/src/http/idempotency.ts` | the 16 documented POSTs, key generation, the per-form key keeper |
| `casedira/src/http/query.ts` | query strings without empty values |
| `casedira/src/http/files.ts` | upload rules for the 3 profiles, declare, signed-link PUT |
| `casedira/src/http/download.ts` | `getFileLink` |
| `casedira/src/http/openFileLink.ts` | `openFileLink` (DOM, kept apart from `download.ts`) |
| `casedira/src/http/index.ts` | the `http` singleton and the public exports |
| `casedira/scripts/check-api.mjs` | `npm run check:api`: contract check of a live API from a terminal |
| `casedira/.env.example` | documents the two `VITE_` variables |
| `casedira/tests/httpClient.test.ts`, `httpParts.test.ts`, `httpFiles.test.ts` | 62 unit tests of `src/http/` (fake server) |
| `casedira/docs/api-foundation.md`, `implementation-plan.md`, `progress-log.md` | documentation |

### Files modified

| File | Change |
|---|---|
| `casedira/src/api.ts` | its own fetch code, `ApiError` class, refresh logic and `CONFIG` removed; now calls `http.*`; `restoreSession` uses `http.refresh()`; `getCases`, `getSubmissions`, `getFocusAreas` pass `{ query }`. Login, logout, case calls and the exported `api` object are unchanged |
| `casedira/src/store/baseQuery.ts` | uses `API_BASE_URL` from `http/config`; sends the cookie (`credentials: 'include'`). Its re-auth is still wrong for this backend (flagged for Session 2) |
| `casedira/package.json` | added the `check:api` script (no dependency added) |
| `CLAUDE.md` | new "API layer (`src/http`)" section, architecture tree, commands, baseQuery note; removed the stale "mock vs real API" text |

### API endpoints

**Checked live** (from a terminal and the app's own client, no `Origin` header, no credentials; read-only or rejected-input requests only):

| Request | Result |
|---|---|
| `GET /health` (server root) | 200 `{"status":"ok"}` |
| `GET /api/v1/health` | 404 (health lives at the root) |
| `GET /api/v1/public/focus-areas` | 200 `{"focus_areas":[]}` (none active right now), `Cache-Control: public, max-age=60` |
| `GET /api/v1/cases`, no token | 401 `UNAUTHORIZED` |
| `GET /api/v1/cases`, garbage bearer | 401 `INVALID_TOKEN` |
| `GET` an unknown route | 404 `NOT_FOUND` |
| `POST /auth/login` `{}` | 400 `VALIDATION_ERROR`, one detail per field |
| `POST /auth/login`, malformed email | 400 |
| `POST /auth/login`, well-formed fake email, wrong password (once) | 401 `INVALID_CREDENTIALS` "Invalid email or password" |
| `POST /auth/refresh`, no cookie | 401 `SESSION_EXPIRED` |
| `POST /public/submissions` `{}` | 400, details for `submitter`, `matter`, `consent` |
| `POST /public/submissions/status` `{}` | 400, details for `reference`, `access_code` |
| `GET` + preflight with 6 browser origins | 403 `FORBIDDEN` "Origin not allowed" for all 6 (see issue 1) |

**Used by the app through the new client** (behaviour checked against a local stub backend, not the live server): `POST /auth/login`, `POST /auth/refresh`, `GET /auth/me`, `POST /auth/logout`, `GET /cases`, `GET /cases/{id}`, `GET /submissions`, `GET /focus-areas`.

**Implemented in the client, unit-tested with a fake server only**: GET/POST/PUT/PATCH/DELETE for everything else; the 16 `Idempotency-Key` POSTs; the three upload profiles and their signed-link PUT; the three download links; 409, 422, 429, 503, 413 handling.

### Tests

| Test | Result |
|---|---|
| `npm run lint` | clean |
| `npm run build` (`tsc -b && vite build`) | passes (see "A bug found by the final check", below) |
| `npm test` | **135 / 135 pass** (73 earlier + 62 for `src/http/`) |
| Browser probes against a local stub backend, using the migrated client: routing, sign-in, return-to, session restore via the refresh cookie | 133 / 133 |
| Same, case-list pagination | 40 / 40 |
| Same, case drawer | 9 / 9 |
| `npm run check:api` against the **live** API | 8 passed, 2 failed (both CORS: `http://localhost:5173` is refused, and the `example.invalid` control is refused as it should be), 2 skipped (wrong-password probe, account checks) |
| `npm run check:api -- --auth` against the **stub** | account section passes (login, no-store, cookie flags, refresh rotation, logout): proves the check works, **not** that the real server behaves the same |
| Clean install of the latest commit (`git archive` + `npm ci` + `npm run build`), Node 26 and Node 22.24 | passes |
| `tsc -b` on each of the last 7 commits | `28baa54`, `8684903`, `b97b866` fail (TS6133 in `api.ts`); `b3fa2fe` and `1c98eac` pass |

The browser probes and the stub backend are scratch files outside the repository and are not committed, so they are not regression tests.

### A bug found by the final check

The last unit test I added (`getFileLink`) imports `download.ts`, which also held `openFileLink`, which uses `document`. The test files are type-checked without DOM types, so `npm run build` failed with TS2584 even though the earlier `tsc` run had passed (that run came before the test was added). It is the same kind of failure as the Vercel one. Fixed by moving `openFileLink` to its own file; the build now passes. Lesson recorded: run the full `lint && build && test` after the last edit, not before it.

### Findings

1. **The API refuses every browser origin I tried**, including `http://localhost:5173`, with `403 FORBIDDEN "Origin not allowed"`, on the request and on the preflight. A browser shows this as a network error. Local development against the real API therefore cannot work until `http://localhost:5173` is added to the server's allowed origins. The deployed site's origin is unknown to me and unverified.
2. **422 in this API is `IDEMPOTENCY_KEY_REUSED`**, never a form error. Form errors are `400 VALIDATION_ERROR` with `details`.
3. **Vercel failure cause (reproduced):** `28baa54`, `8684903` and `b97b866` fail `tsc -b` on an unused helper in `api.ts` (TS6133, caught by `noUnusedLocals`). Fixed since `b3fa2fe`. The latest commit builds from a clean install. If Vercel still fails on it, the cause is a project setting (Root Directory must be `casedira`; Node 22.x), and I need the log.
4. **Cross-site cookie risk.** The refresh cookie is set by the Railway domain; on a Vercel domain it is a third-party cookie, which Safari blocks by default, so sessions may not survive a reload on iPhones. A same-origin rewrite fixes it (proposed `vercel.json` in api-foundation.md section 6; not applied).
5. The local `.env.local` still has `VITE_USE_MOCK=true`; it does nothing now and the config check says so.

### Outstanding issues

1. **CORS allow-list** (owner action on Railway): add `http://localhost:5173` and the real production origin. Then run `npm run check:api -- --origin http://localhost:5173 --origin https://<production>`.
2. **Vercel**: the log was not visible to me. Owner: confirm Root Directory `casedira`, Node 22.x, and paste the log if a build still fails. Planned for Session 10: `vercel.json` (SPA fallback, optional `/api/v1` rewrite) and `engines` in `package.json`; not created, because the hosting choice is the owner's.
3. **Not tested live** (needs an account, a Turnstile token, or would create or hammer real data): PUT, PATCH and DELETE; 409, 422, 429; uploads and downloads against the real storage; idempotency replay (`Idempotent-Replayed`); `no-store` on authenticated answers; the refresh cookie's flags; refresh rotation; logout. `npm run check:api -- --auth` covers the account-dependent part once an account's email and password are supplied through environment variables.
4. `src/store/baseQuery.ts` sends the refresh token in the request body (wrong for this backend); unused by the UI; fix or replace in Session 2 if RTK Query is adopted.
5. A stray untracked `package-lock.json` sits at the repository root (the app's is in `casedira/`). I did not create or delete it; probably safe to remove.
6. `openFileLink` has no automated test (it needs a browser).
7. Open from before Session 1: the "pagination only on the login pages" request. There is no list on the login pages; I asked which page was meant, or whether to build a login-activity page, and have no answer yet.
8. Architecture brief received at the end of this session: the folder structure and decisions are in implementation-plan.md ("Architecture proposal"), awaiting approval before Session 2.

### Is Session 1 complete?

Of the 12 requirements, items 1 to 10 are built and unit-tested; their live behaviour is verified only for the read-only and rejected-input requests listed above. Item 11 (CORS and production configuration) is checked, and the result is a blocker that only the owner can clear. Item 12 (Vercel) is explained by a reproduced cause, but I could not see Vercel's own log, so it is "identified", not "confirmed". The login still works (probes 133/133 against the stub), and no UI was added.

---

## Session 0: work before the plan (earlier in the project)

- Brand colour `#1f5066` applied through tokens in `src/index.css`.
- Server-driven pagination of the case list (`?page=`, search gated to 2+ characters, overview counts).
- All `tsc` and lint errors fixed (the `api.ts` unused helper that broke the Vercel build).
- Frontend routing architecture: `src/routes.ts` as the single route map, `permissions.ts`, `RequireAuth` / `RequireAccess`, nested `CaseLayout`, 404 and 403 pages, return-to after sign-in; 133 browser checks against a stub (not committed) plus unit tests.
- `docs/routes.md`: a route-by-route reference generated from the OpenAPI document.
