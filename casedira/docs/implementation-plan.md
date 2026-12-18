# CaseDira implementation plan

Ten sessions, in order. Backend: `https://csd-server-production.up.railway.app` (OpenAPI: `/openapi.json`, UI at `/docs/`; route-by-route reference: [routes.md](routes.md)). History and test results: [progress-log.md](progress-log.md).

## Rules for every session

**At the beginning**

1. Read this file.
2. Read `progress-log.md`.
3. Inspect the relevant existing code.
4. Confirm what is already implemented.
5. Identify dependencies and missing requirements.

**At the end**

1. Update this file.
2. Update `progress-log.md`.
3. List the files created or modified.
4. List the API endpoints integrated.
5. List the tests performed and their results.
6. List the outstanding issues.
7. Confirm whether the session is actually complete.

Never silently skip a requirement. Never mark an untested feature as complete. A feature is "done" here only if it was run, not only type-checked.

## Standing constraints (from the project owner and CLAUDE.md)

- React + Vite + React Router + Tailwind, functional components and hooks. No Next.js or other framework. Inspect the existing dependencies before installing anything.
- The OpenAPI document is the source of truth. Do not invent routes, permission keys, or token-storage strategies.
- Permissions come from the `permissions` object of `GET /auth/me`, never from a role or title. The server enforces; the client only decides what to show.
- No `localStorage` / `sessionStorage` (ESLint enforces it). The one legacy exception is the offline queue in `AppProvider`.
- Preserve the existing login page and its working behaviour. Compatible with Vite and Vercel.
- Verify with `npm run lint && npm run build && npm test`, and by running the app.

## Status at a glance

| # | Session | Status |
|---|---|---|
| 0 | Earlier work: brand colour, server-driven pagination, tsc/lint fixes, frontend routing, route reference doc | Done and verified (see the log) |
| 1 | API foundation | **Done in code and unit-tested; live checks partial; two items need the project owner** (see below) |
| 2 | Authentication | **Mostly done:** `/accept-invite`, `/forgot-password`, `/reset-password` built (2026-12-17). Not done: rewiring login/refresh/session onto the new `src/http` client and the Redux store (the app still runs on `AppProvider` + `src/api.ts`) |
| 3 | Public portal | **Built, stand-in-verified (2026-12-17):** `/submit`, `/submit/status`, `/apply`, `/apply/status`. Needs the firm's privacy notice text and version, and a live Turnstile run (see `screen-audit.md`) |
| 4 | Staff dashboard | **Partly done:** the Tasks view and the real overdue count (sidebar badge, bell), Settings, Intake links, and the AI Assistant card (priorities and counts from real data; the AI parts are built but not connected, see `ai-assistant.md`) |
| 5 | Submission management | **Built, stand-in-verified (2026-12-17):** `/submissions`, `/submissions/:id`, `/applications`, `/applications/:id` |
| 6 | Case management | **Built, stand-in-verified (2026-12-17):** `/cases/new`, the case page, overview (edit, stage, assignments) |
| 7 | Case work | **Built, stand-in-verified (2026-12-17):** timeline, notes, parties, documents, case tasks, `/tasks` |
| 8 | Staff management | **Built, stand-in-verified (2026-12-17):** invite, resend, \"waiting to activate\" (earlier), plus `/staff`, `/staff/history`, `/staff/:id` (edit, suspend/reactivate, role, permissions, focus areas) |
| 9 | Focus areas | **Built, stand-in-verified (2026-12-17):** `/focus-areas` (list, create, edit, retire, restore) |
| 10 | Final integration and testing | Not started against the live server. A stand-in-server pass over every route is in `screen-audit.md` |

## Screens build (2026-12-17): Sessions 2-9 as screens

Requested by the owner after noticing missing screens. The audit, every screen, its endpoints and the
verification are in [screen-audit.md](screen-audit.md). This is the screens only: the session list below keeps
its other items (rewiring auth onto `src/http`, Redux adoption, offline write queue, the live run).

## AI Assistant card on the dashboard (2026-12-17)

Requested by the owner as a stand-alone task. The card is built; **no AI service exists** (the OpenAPI document has no assistant, chat, summary or insight endpoint), so it is split: priorities and counts are worked out from the person's own cases and tasks by fixed rules (real data, labelled "not written by AI"), and insights, summaries and chat sit behind one interface (`src/ai/`) that is "not connected" until a backend exists. Write-up, the proposed contract and the data-protection decision for the owner: [ai-assistant.md](ai-assistant.md). Part of Session 4 (the Dashboard).

## Public website and public routes (2026-12-18)

Requested by the owner as a stand-alone task: the landing page, About, Features, How it works, Contact, Privacy policy, Terms and `/accept-invite/:token`. Built and stand-in-verified; **the staff dashboard moved from `/` to `/dashboard`** so `/` can be the public landing page. It was then redesigned after a design reference (premium SaaS presentation, brand palette kept): see public-site.md, "Visual design". Open items for the owner (contact endpoint, invitation lookup endpoint, lawyer review of the legal drafts, real contact details, copy review) are listed in [public-site.md](public-site.md). It does not change the ten sessions below; Session 3 (public portal) still needs the privacy notice text and version, which `/privacy-policy` is a draft toward.

## Roles, permissions and the sidebar (2026-12-18)

Requested by the owner as a stand-alone task: role-based access for the sidebar, the routes and the buttons, from the roles and permissions that already exist. Built and stand-in-verified: one permission table (`src/abilities.ts`), a three-state sidebar (link, greyed with a reason, not shown), every page's buttons reading the same table. Nothing was invented; what the checklist asks for and the product lacks (export, settings, delete and approve permissions, the paralegal default set, which role an item is for) is reported in [permissions.md](permissions.md). It does not change the ten sessions below.

## Invitation workflow (pulled forward from Sessions 2 and 8)

Requested by the owner as a stand-alone task: the complete chain from sending an invitation to accepting it and signing in. Full write-up, contract and manual test steps: [invitations.md](invitations.md).

| Requirement | Status |
|---|---|
| Study the documentation (create, token, link, fields, expiry, validation, response) | Done; answers in invitations.md section 1. Documented gaps: link base URL, token lifetime, no "check link" endpoint |
| Invite a paralegal / a supervisor (forms from the real schemas, success and error messages, status, no duplicates, resend, permissions) | Built: `/staff/invite`. Verified against a local stub and unit tests; **not against the real backend** |
| Invitation email and link | The backend's. Nothing built in the frontend (by design). **Unverified**: the link's base URL, delivery |
| `/accept-invite` page (token from the fragment, invalid/expired message, password + confirm, rules, show/hide, loading, no double submit) | Built. Same verification. "Validate before accepting": the API has no such endpoint |
| `POST /auth/accept-invite` and every error case | Built. Live: `{}` and an unknown token checked against the real server (400s as documented); a real acceptance **not tested** |
| After acceptance | The API does not sign anyone in, so: redirect to `/login`, email filled in, success note |
| Routing and security | `/accept-invite` public; signed-in staff handled; the server validates tokens and permissions |
| The 14 tests | 1-3, 5-14 against the stub: passed. 4 (a delivered email) and everything "live": **not tested** (needs a supervisor account, a mailbox, and the CORS origin allowed) |

Decision taken while doing it: the `services/` and `forms/` folders of the architecture proposal below were created (for this feature only). The rest of the proposal is still awaiting approval.

## Architecture proposal (awaiting the project owner's approval)

Written in response to the architecture brief. Zero new dependencies. The existing project is adapted, not rebuilt. See the section "Proposed structure" below once approved; until then Sessions 2 to 10 do not start. (`services/` and `forms/` already exist for the invitation workflow; nothing else of the proposal was built.)

Principles the brief sets: keep API logic out of UI components; reusable API service modules; centralized authentication and session management in React Context (or the existing state solution); protected and permission-based routes; public layouts separate from staff layouts; reusable components and form validation; loading, empty, success and error states; preserve the login page; stay compatible with Vite and Vercel.

### Proposed structure

```
src/
  main.tsx  App.tsx  routes.ts  permissions.ts  fragmentToken.ts   (as today)
  http/                  transport: ONE client, errors, idempotency, files        (Session 1, done)
  services/              NEW  one module per backend resource; no React; the only importers of http/
    auth.ts  cases.ts  submissions.ts  tasks.ts  staff.ts  applications.ts
    focusAreas.ts  publicPortal.ts  documents.ts   (each owns its types + backend-to-screen mapping)
  auth/                  NEW  the session
    AuthProvider.tsx  useAuth.ts  session.ts (pure state machine)  returnTo.ts
  state/                 AppProvider keeps the case list, filters, drafts, offline queue, toast
  forms/                 NEW  validators.ts (pure), useForm.ts, server-error mapping, key keeper wiring
  hooks/                 useDocumentEvent + NEW useResource.ts (load / reload / stale-reply safe), useAction.ts (mutations)
  component/             layouts, guards, shared bits (as today)
    form/                NEW  Field, TextInput, TextArea, Select, FileInput, SubmitButton, FormError
    feedback/            NEW  LoadingState, ErrorState (with retry), SuccessNotice, AsyncBoundary
  pages/
    public/              /submit, /submit/status, /apply, /apply/status, landing
    auth/                forgot / reset / accept-invite
    staff/<feature>/     submissions/, cases/, tasks/, staff/, focus-areas/ (page + its own components)
  url/  store/  pagination.ts  utils.ts   (as today; store/ stays dormant, see decision 2)
```

How the parts work together (one direction only): component or page -> `useResource` / `useAction` / `useForm` -> `services/*` -> `http/` -> network. `auth/` owns who is signed in and tells `http/` the token; `routes.ts` + `permissions.ts` + `RouteGuards` decide who may open what.

Decisions needed from the project owner:

1. Extract authentication out of `AppProvider` into `auth/AuthProvider` (recommended, Session 2), keeping `useApp()` fields working until every consumer is moved.
2. The Redux/RTK Query store has no endpoints and nothing uses it. Recommendation: do not adopt it (two data layers holding legal cases is a liability); keep it dormant and decide in Session 10 whether to delete it.
3. Move existing pages into `pages/public|auth|staff/...` as each is touched, or all at once in a mechanical first step of Session 2 (recommended: all at once, verified by `tsc` and the tests).

## Session 1: API foundation

Requirements and where each stands:

| # | Requirement | Status |
|---|---|---|
| 1 | Centralized API configuration | Done: `src/http/resolveConfig.ts`, `config.ts`, `.env.example` |
| 2 | Configure the Railway API base URL | Done (default `…/api/v1`, overridable by `VITE_API_BASE_URL`) |
| 3 | Reusable API service | Done: `src/http/client.ts` (typed calls per resource come in the sessions that need them) |
| 4 | Reusable GET, POST, PATCH, PUT, DELETE | Done, unit-tested with a fake server; **not exercised against the live server** (writes need an account) |
| 5 | JSON requests and responses | Done, unit-tested; live GET/POST error shapes checked |
| 6 | Centralized error handling | Done: `ApiError`, `kind`, `describeFailure`, `fieldErrors` |
| 7 | 401, 403, 404, 422, 429 | Done, unit-tested. Live: 401, 403 (CORS), 404, 400 only. **422 is `IDEMPOTENCY_KEY_REUSED` here, not validation.** 422 and 429 not provoked live |
| 8 | File uploads and downloads | Done: `files.ts`, `download.ts`; unit-tested; **not run against the real storage** (needs an account / CAPTCHA token) |
| 9 | Idempotency-Key | Done for all 16 documented POSTs; unit-tested; replay not provoked live |
| 10 | no-store | Done on the client side (every call). Server-side headers on authenticated answers **not checked live** (needs `check:api --auth` with an account) |
| 11 | CORS and production environment | Checked: **the API refuses every browser origin I tried, including `localhost:5173`.** Needs the project owner (allow-list on Railway) |
| 12 | The Vercel build failure | Cause reproduced (old commits fail `tsc -b`); the latest commit builds clean. The Vercel log itself was not visible: **needs the owner's log if it still fails** |

Open items carried forward: see the progress log, "Session 1 outstanding issues".

## Session 2: Authentication

Endpoints: `POST /auth/login`, `/auth/logout`, `/auth/refresh`, `GET /auth/me`, `POST /auth/forgot-password`, `/auth/reset-password`, `/auth/accept-invite`.

- Follow the backend's exact authentication contract. Do not invent a different token-storage strategy.
- Access token in memory; the documented HttpOnly refresh cookie; restore the session on load.
- On an expired access token: refresh and retry once (done in the client; wire it to the session).
- Logout; forgot-password, reset-password and accept-invite flows (the emailed links carry `#token=`).
- Protected routes; handle invalid credentials and expired sessions; redirects.
- Preserve the existing login design. Test every flow.
- Known: `src/store/baseQuery.ts` re-auth sends the refresh token in the body, which is wrong for this backend (unused today).
- Needs a real account for live testing (the owner provides one, via environment variables, never in chat or files).
- **Done already (see "Invitation workflow"):** the `/accept-invite` flow and its sign-in hand-off. Everything else in this list is still to do.

## Session 3: Public portal

Landing page; case submission form with files and CAPTCHA (Cloudflare Turnstile); confirmation; status check; public focus areas; paralegal application form; idempotency so a double click cannot create duplicates; test the full flow.

## Session 4: Staff dashboard

Use `GET /auth/me`, `/cases`, `/tasks`, `/submissions`, `/staff`, each only where permissions allow. No invented dashboard endpoint. Supervisor vs paralegal views; the permissions object, not titles; the Director is protected. Test with different accounts.

## Session 5: Submission management

Inbox, details, stage/triage, conflict check, notes, message to the submitter, file viewing and downloading, convert to a case. Test every action.

## Session 6: Case management

List, search and filters, details, create, edit, stage, assignment (`PUT /cases/{id}/assignments`), permissions respected.

## Session 7: Case work

Notes, timeline, parties, documents (declare, upload, register), tasks (create, edit, complete, cancel, reopen), deadlines.

## Session 8: Staff management

List, details, invite paralegal or supervisor, resend invite, edit, suspend and reactivate, permissions, promote and demote, history. The Director is protected.

**Done already (see "Invitation workflow"):** invite paralegal, invite supervisor, resend invite, and the "waiting to activate" list. To do: the rest.

## Session 9: Focus areas

List, details, create and edit only if documented, assign to paralegals if supported, show on the public form.

## Session 10: Final integration and testing

A 20-item audit, fix bugs, console errors, production environment variables, Vercel configuration (`vercel.json`: SPA fallback and, if chosen, the `/api/v1` rewrite; `engines`; Root Directory `casedira`), production build, verify the deployment. Do not claim a feature is complete unless it has been tested.
