# CaseDira: routes, section by section

Built from the backend's own OpenAPI document (`openapi.json`, Swagger UI at `/docs/`; 52 paths, 64 operations, version 1.0.0) and the route map in `src/routes.ts`. Snapshot of 2026-12-16. If the backend changes, this file is stale: the route map (`src/routes.ts`) and the live document win.

Each route below says who may open it, where it stands in the app today, what its screen shows and can do, and then every endpoint behind it with its parameters, request body, response fields and errors, copied from the document. An endpoint used by several routes is described in full once, at its first route, and linked after that.

## Contents

1. [How the API works](#1-how-the-api-works)
2. [Route index](#2-route-index)
3. [Public routes](#3-public-routes)
4. [Staff routes](#4-staff-routes)
5. [Documented endpoints with no screen](#5-documented-endpoints-with-no-screen)
6. [Gaps and decisions](#6-gaps-and-decisions)

## 1. How the API works

The server behind CaseDira, a case-management system for **one legal firm**: a public case-submission form and a staff app.

### Architecture in brief (the full version is `docs/architecture.md`)
- **One firm, one deployment, one API.** It is NOT multi-tenant: there is no organisation or tenant id anywhere.
- **Two audiences.** The *public* (no login, everything under `/public`: submit a case, apply to become a paralegal, check on either, list focus areas) and *staff* (login, everything else).
- **Two kinds of staff**, `supervisor` and `paralegal`. What a person may do is the `permissions` object on their profile, never their role or title ("Director" is only a label). Build screens from `permissions`; the server and the database enforce the same rules, so a hidden button is a convenience, not security.
- **The Director** (`is_director`) is protected: nobody else can suspend, demote or edit them.
- **Focus areas** are the categories cases belong to. A paralegal covers one or more.
- **Nobody signs up.** Supervisors invite people by email; the invited person chooses their own password.

### Conventions
- JSON in, JSON out. Field names are `snake_case`. Dates are `YYYY-MM-DD`, timestamps are ISO 8601 UTC.
- Success: `{ "success": true, "data": ... }`. Failure: `{ "success": false, "error": { "code", "message", "details"? }, "timestamp" }`.
  Switch on `error.code`, never on the message. `details` lists `{ field, message }` for each invalid input.
- Send `Content-Type: application/json` on every POST, with a body (use `{}` if there is nothing to send).
- Responses that contain tokens or personal data are sent with `Cache-Control: no-store`.
- **Retrying safely:** requests that create something (submit a case, invite someone, create a focus area) accept an optional `Idempotency-Key` header. Send the same key when you retry after a lost answer and the work is done once and you get the original answer back (`Idempotent-Replayed: true`).

### Signing in
Call `POST /auth/login`. Keep the returned `access_token` **in memory** and send it as `Authorization: Bearer <token>`.
The refresh token is set as an httpOnly cookie that JavaScript cannot read; use `credentials: "include"` on the login,
refresh and logout calls so the browser stores and sends it. When a call returns `401` with code `TOKEN_EXPIRED`, call
`POST /auth/refresh` once and retry. On page load, call `POST /auth/refresh` to restore the session.

### Rate limits
Limits are per IP address. A `429` response has code `RATE_LIMIT_EXCEEDED` and a `Retry-After` header.


### Permissions

What a person may do is the `permissions` object of `GET /auth/me`. Only keys that are `true` are granted. These are the 16 keys:

| Key | Where it matters |
|---|---|
| `view_staff` | route: `/staff`, `/staff/history`, `/staff/:staffId`<br>named in: `GET /staff/{id}/focus-areas`, `PUT /staff/{id}/focus-areas`, `GET /staff`, `GET /staff/history`, `GET /staff/{id}`, `PATCH /staff/{id}`, `PATCH /staff/{id}/status`, `PATCH /staff/{id}/permissions`, `PATCH /staff/{id}/role`, `GET /applications/{id}`, `GET /cases/{id}`, `GET /cases/{id}/notes`, `GET /cases/{id}/tasks`, `GET /submissions/{id}` |
| `onboard_paralegals` | route: `/staff/invite`<br>named in: `POST /staff/paralegals`, `POST /staff/{id}/resend-invite`, `POST /applications/{id}/invite` |
| `edit_paralegals` | named in: `PATCH /staff/{id}` |
| `manage_paralegal_status` | named in: `PATCH /staff/{id}/status` |
| `manage_paralegal_focus` | named in: `POST /staff/paralegals`, `GET /staff/{id}/focus-areas`, `PUT /staff/{id}/focus-areas`, `POST /applications/{id}/invite` |
| `manage_supervisors` | route: `/staff/invite`<br>named in: `POST /staff/supervisors`, `POST /staff/{id}/resend-invite`, `PATCH /staff/{id}`, `PATCH /staff/{id}/status`, `PATCH /staff/{id}/permissions`, `PATCH /staff/{id}/role` |
| `manage_focus_areas` | named in: `POST /focus-areas`, `PATCH /focus-areas/{id}` |
| `view_all_cases` | route: `/cases/new`<br>named in: `GET /cases`, `POST /cases`, `PATCH /cases/{id}`, `POST /cases/{id}/notes`, `POST /cases/{id}/parties`, `PATCH /cases/{id}/parties/{partyId}`, `DELETE /cases/{id}/parties/{partyId}`, `POST /cases/{id}/documents/uploads`, `GET /cases/{id}/documents`, `POST /cases/{id}/documents`, `POST /cases/{id}/documents/{docId}/remove`, `POST /cases/{id}/tasks`, `PATCH /cases/{id}/tasks/{taskId}` |
| `view_focus_cases` | named in: `GET /cases` |
| `create_cases` | route: `/cases/new`<br>named in: `POST /cases`, `POST /submissions/{id}/convert` |
| `edit_cases` | named in: `PATCH /cases/{id}`, `POST /cases/{id}/notes`, `POST /cases/{id}/parties`, `PATCH /cases/{id}/parties/{partyId}`, `DELETE /cases/{id}/parties/{partyId}`, `POST /cases/{id}/documents/uploads`, `GET /cases/{id}/documents`, `POST /cases/{id}/documents`, `POST /cases/{id}/documents/{docId}/remove`, `POST /cases/{id}/tasks`, `PATCH /cases/{id}/tasks/{taskId}` |
| `assign_cases` | named in: `PUT /cases/{id}/assignments` |
| `view_case_submissions` | route: `/submissions`, `/submissions/:submissionId`<br>named in: `GET /submissions`, `GET /submissions/{id}`, `GET /submissions/{id}/files/{fileId}/link` |
| `manage_case_submissions` | route: `/submissions`, `/submissions/:submissionId`<br>named in: `POST /submissions/{id}/convert`, `GET /submissions`, `GET /submissions/{id}`, `PATCH /submissions/{id}`, `GET /submissions/{id}/files/{fileId}/link` |
| `view_paralegal_applications` | route: `/applications`, `/applications/:applicationId`<br>named in: `GET /applications`, `GET /applications/{id}`, `GET /applications/{id}/files/{fileId}/link` |
| `manage_paralegal_applications` | route: `/applications`, `/applications/:applicationId`<br>named in: `GET /applications`, `GET /applications/{id}`, `PATCH /applications/{id}`, `GET /applications/{id}/files/{fileId}/link`, `POST /applications/{id}/invite` |

### Shared error responses

- **IdempotencyInProgress** — Another request with the same `Idempotency-Key` is still being processed (`IDEMPOTENCY_IN_PROGRESS`). Wait `Retry-After` seconds, then retry with the same key.
- **IdempotencyKeyReused** — This `Idempotency-Key` was already used for a **different** request (`IDEMPOTENCY_KEY_REUSED`). A key stands for one request: use a new key for a new request.
- **Unauthorized** — No token (`UNAUTHORIZED`), a bad token (`INVALID_TOKEN`), or an expired one (`TOKEN_EXPIRED`: call /auth/refresh, then retry).
- **PermissionDenied** — Not allowed. `INSUFFICIENT_PERMISSIONS`: you lack a permission for this. `FORBIDDEN`: a rule, such as changing your own status, role or permissions, changing the **Director** (nobody but the Director can, and then only their own name and title), or giving someone a permission you do not hold yourself. `ACCOUNT_SUSPENDED`: the caller is suspended.
- **NotFound** — There is nothing with that id (`NOT_FOUND`), or you may not see it.
- **BadRequest** — Invalid input (`VALIDATION_ERROR`, with `details` per field), a request that was not JSON, a missing/failed CAPTCHA, or a file rule (`INVALID_INPUT`).
- **Forbidden** — The request came from a website that is not allowed (`FORBIDDEN`).
- **TooManyRequests** — Too many requests from this address (`RATE_LIMIT_EXCEEDED`). Wait for `Retry-After` seconds.
- **ServiceUnavailable** — A service we depend on (sign-in, CAPTCHA or file storage) is temporarily unavailable (`EXTERNAL_SERVICE_ERROR`). Try again shortly.

## 2. Route index

| # | Path | Name | Audience | Needs | Status |
|---|---|---|---|---|---|
| 1 | `/login` | Sign in | public | — | working |
| 2 | `/forgot-password` | Forgot password | public | — | built |
| 3 | `/reset-password` | Reset password | public | — | built |
| 4 | `/accept-invite` | Accept invitation | public | — | built (see [invitations.md](invitations.md)) |
| 5 | `/submit` | Submit a case | public | — | built |
| 6 | `/submit/status` | Check on a submission | public | — | built |
| 7 | `/apply` | Apply to become a paralegal | public | — | built |
| 8 | `/apply/status` | Check on an application | public | — | built |
| 9 | `/dashboard` | Dashboard | staff | any staff | working (moved from `/` on 2026-12-18; `/` is now the public landing page) |
| 10 | `/cases` | Cases | staff | any staff | working |
| 11 | `/cases/new` | New case | staff | `create_cases + view_all_cases` | built |
| 12 | `/cases/:caseId` | Case: Overview | staff | any staff (server: "anyone who may see the case") | built |
| 13 | `/cases/:caseId/timeline` | Case: Timeline | staff | any staff (server: "anyone who may see the case") | built |
| 14 | `/cases/:caseId/notes` | Case: Notes | staff | any staff (server: "anyone who may see the case") | built |
| 15 | `/cases/:caseId/parties` | Case: Parties | staff | any staff (server: "anyone who may see the case") | built |
| 16 | `/cases/:caseId/documents` | Case: Documents | staff | any staff (server: "anyone who may see the case") | built |
| 17 | `/cases/:caseId/tasks` | Case: Tasks | staff | any staff (server: "anyone who may see the case") | built |
| 18 | `/follow-ups` | Follow-ups | staff | any staff | working · not in docs |
| 19 | `/tasks` | Tasks | staff | any staff | built |
| 20 | `/submissions` | Submissions | staff | `view_case_submissions or manage_case_submissions` | built |
| 21 | `/submissions/:submissionId` | Submission | staff | `view_case_submissions or manage_case_submissions` | built |
| 22 | `/applications` | Applications | staff | `view_paralegal_applications or manage_paralegal_applications` | built |
| 23 | `/applications/:applicationId` | Application | staff | `view_paralegal_applications or manage_paralegal_applications` | built |
| 24 | `/staff` | Staff | staff | `view_staff` | built |
| 25 | `/staff/history` | Staff history | staff | `view_staff` | built |
| 26 | `/staff/invite` | Invite staff | staff | `onboard_paralegals or manage_supervisors` | built (see [invitations.md](invitations.md)) |
| 27 | `/staff/:staffId` | Staff member | staff | `view_staff` or own id | built |
| 28 | `/focus-areas` | Focus areas | staff | any staff | built |
| 29 | `/community-members` | Community members | staff | any staff | placeholder · not in docs |
| 30 | `/intake-links` | Intake links | staff | any staff | built (no endpoint of its own) |
| 31 | `/settings` | Settings | staff | any staff | built (no endpoint of its own) |
| 32 | `/faq` | FAQ | staff | any staff | placeholder · not in docs |
| 33 | `/help` | Contact us / Help | staff | any staff | placeholder · not in docs |
| 34 | `/logout` | Log out | staff | any staff | working |

**Public website routes (added 2026-12-18, not part of the 2026-12-16 snapshot, so they are not numbered above).** They are this app's own pages: none of them is a documented backend workflow, so none has an endpoint of its own except the invitation hand-off. Details and the API gaps: [public-site.md](public-site.md).

| Path | Name | Audience | Frame | Endpoint |
|---|---|---|---|---|
| `/` | Home (landing) | public, signed in or not | SiteLayout | none |
| `/about` | About | public | SiteLayout | none |
| `/features` | Features | public | SiteLayout | none |
| `/how-it-works` | How it works | public | SiteLayout | none |
| `/contact` | Contact | public | SiteLayout | **none exists** (the form hands a prepared email to the visitor's email app) |
| `/privacy-policy` | Privacy policy (draft) | public | SiteLayout | none |
| `/terms` | Terms and conditions (draft) | public | SiteLayout | none |
| `/accept-invite/:token` | Accept invitation (path form) | public | AuthLayout | `POST /auth/accept-invite`, through a hand-off to `/accept-invite#token=…` |

`*` (any other URL) shows the 404 page. A malformed id in a URL (not a UUID) is a 404 without calling the server. A signed-in person without the permission gets a "no access" page, not a redirect.

## 3. Public routes

No login. The backend protects these with CAPTCHA (Turnstile) and strict per-IP rate limits, so a screen must handle `429 RATE_LIMIT_EXCEEDED` (`Retry-After`) and a failed CAPTCHA.

### 1. `/login` — Sign in

| | |
|---|---|
| Audience | **Public**: no login |
| Frame | draws its own frame (centred sign-in card) |
| Status | Working (the existing sign-in page) |

**Shows**

- Who am I — `GET /auth/me` · The signed-in person's profile and permissions.

**Actions and forms**

- Log in with email and password — `POST /auth/login` · Returns an access token in the body and sets the refresh token as an httpOnly cookie (`csd_refresh`, scoped to `/api/v1/auth`).
- Get a new access token — `POST /auth/refresh` · Uses the `csd_refresh` cookie (sent automatically by the browser when you use `credentials: "include"`).

**Endpoints**


<a id="op-post-auth-login"></a>
#### `POST /auth/login` — Log in with email and password

**Auth:** public (no token) · operationId `login`

> Returns an access token in the body and sets the refresh token as an httpOnly cookie (`csd_refresh`, scoped to `/api/v1/auth`).
> A wrong password and an unknown email give the **identical** `401 INVALID_CREDENTIALS`.
> Accounts that are suspended, or that have no staff profile yet, are refused with `403` and receive no token.
>
> Throttling: 5 failed attempts per email **and** address per 15 minutes, 30 per address. Successful logins never count.
> Send the request with `credentials: "include"` or the browser will ignore the cookie.

**Request body** (`application/json`, required)

| Field | Type | Required | Notes |
|---|---|---|---|
| `email` | string (email) | yes | Trimmed and lower-cased by the server. length 0–254 |
| `password` | string | yes | Sent exactly as typed (never trimmed). length 1–128 |

**Response 200** — Logged in.

| `data` field | Type | Required | Notes |
|---|---|---|---|
| `access_token` | string | yes | Send as `Authorization: Bearer <access_token>`. Keep it in memory |
| `token_type` | `"Bearer"` | yes |  |
| `expires_in` | integer | yes | Seconds until it expires |
| `expires_at` | integer |  | Unix time (seconds) when it expires |
| `user` | object | yes |  |
| `user.id` | string (uuid) | yes |  |
| `user.email` | string (email) | yes |  |
| `user.full_name` | string | yes |  |
| `user.role` | string | yes | Supervisors see everything; paralegals only the cases in their focus areas. one of `supervisor`, `paralegal` |
| `user.title` | string or null | yes | Display label only (Director, Team Lead...). It grants nothing; permissions do |
| `user.status` | string | yes | one of `active`, `suspended` |
| `user.permissions` | object | yes | What the person may do. Only keys that are `true` are granted; a missing key means not granted |
| `user.permissions.view_staff` | boolean |  |  |
| `user.permissions.onboard_paralegals` | boolean |  |  |
| `user.permissions.edit_paralegals` | boolean |  |  |
| `user.permissions.manage_paralegal_status` | boolean |  |  |
| `user.permissions.manage_paralegal_focus` | boolean |  |  |
| `user.permissions.manage_supervisors` | boolean |  |  |
| `user.permissions.manage_focus_areas` | boolean |  |  |
| `user.permissions.view_all_cases` | boolean |  |  |
| `user.permissions.view_focus_cases` | boolean |  |  |
| `user.permissions.create_cases` | boolean |  |  |
| `user.permissions.edit_cases` | boolean |  |  |
| `user.permissions.assign_cases` | boolean |  |  |
| `user.permissions.view_case_submissions` | boolean |  |  |
| `user.permissions.manage_case_submissions` | boolean |  |  |
| `user.permissions.view_paralegal_applications` | boolean |  |  |
| `user.permissions.manage_paralegal_applications` | boolean |  |  |

**Errors**

- `400` — BadRequest (shared; see "Shared error responses")
- `401` — Wrong email or password.
- `403` — The account is suspended (`ACCOUNT_SUSPENDED`), has no staff profile (`ACCOUNT_PENDING`), or the request came from a website that is not allowed (`FORBIDDEN`).
- `429` — TooManyRequests (shared; see "Shared error responses")
- `503` — ServiceUnavailable (shared; see "Shared error responses")


<a id="op-post-auth-refresh"></a>
#### `POST /auth/refresh` — Get a new access token

**Auth:** public (no token) · operationId `refreshSession`

> Uses the `csd_refresh` cookie (sent automatically by the browser when you use `credentials: "include"`).
> The refresh token **rotates**: the response sets a new cookie. Must be sent as JSON with the body `{}`, otherwise `400`.
> On `401 SESSION_EXPIRED` or `403` the cookie is cleared and the person must log in again. On `503` the cookie is kept: try again.
> Call this on page load to restore a session, since the access token only lives in memory.

**Parameters**

| Field | Type | Required | Notes |
|---|---|---|---|
| `csd_refresh` | string (cookie) | yes | Set by login. Browsers send it automatically |

**Request body** (`application/json`, required)

Send `{}`: no fields (the API wants a JSON body on every POST).

**Response 200** — A new access token, and a rotated refresh cookie.

| `data` field | Type | Required | Notes |
|---|---|---|---|
| `access_token` | string | yes | Send as `Authorization: Bearer <access_token>`. Keep it in memory |
| `token_type` | `"Bearer"` | yes |  |
| `expires_in` | integer | yes | Seconds until it expires |
| `expires_at` | integer |  | Unix time (seconds) when it expires |
| `user` | object | yes |  |
| `user.id` | string (uuid) | yes |  |
| `user.email` | string (email) | yes |  |
| `user.full_name` | string | yes |  |
| `user.role` | string | yes | Supervisors see everything; paralegals only the cases in their focus areas. one of `supervisor`, `paralegal` |
| `user.title` | string or null | yes | Display label only (Director, Team Lead...). It grants nothing; permissions do |
| `user.status` | string | yes | one of `active`, `suspended` |
| `user.permissions` | object | yes | What the person may do. Only keys that are `true` are granted; a missing key means not granted |
| `user.permissions.view_staff` | boolean |  |  |
| `user.permissions.onboard_paralegals` | boolean |  |  |
| `user.permissions.edit_paralegals` | boolean |  |  |
| `user.permissions.manage_paralegal_status` | boolean |  |  |
| `user.permissions.manage_paralegal_focus` | boolean |  |  |
| `user.permissions.manage_supervisors` | boolean |  |  |
| `user.permissions.manage_focus_areas` | boolean |  |  |
| `user.permissions.view_all_cases` | boolean |  |  |
| `user.permissions.view_focus_cases` | boolean |  |  |
| `user.permissions.create_cases` | boolean |  |  |
| `user.permissions.edit_cases` | boolean |  |  |
| `user.permissions.assign_cases` | boolean |  |  |
| `user.permissions.view_case_submissions` | boolean |  |  |
| `user.permissions.manage_case_submissions` | boolean |  |  |
| `user.permissions.view_paralegal_applications` | boolean |  |  |
| `user.permissions.manage_paralegal_applications` | boolean |  |  |

**Errors**

- `400` — BadRequest (shared; see "Shared error responses")
- `401` — No cookie, or the session has ended or been revoked.
- `403` — The account has been suspended since login.
- `429` — TooManyRequests (shared; see "Shared error responses")
- `503` — ServiceUnavailable (shared; see "Shared error responses")


<a id="op-get-auth-me"></a>
#### `GET /auth/me` — Who am I

**Auth:** signed-in staff (`Authorization: Bearer`) · operationId `getCurrentUser`

> The signed-in person's profile and permissions. Use it to check a session and to read what the user may do.

**Response 200** — The current user.

| `data` field | Type | Required | Notes |
|---|---|---|---|
| `user` | object | yes |  |
| `user.id` | string (uuid) | yes |  |
| `user.email` | string (email) | yes |  |
| `user.full_name` | string | yes |  |
| `user.role` | string | yes | Supervisors see everything; paralegals only the cases in their focus areas. one of `supervisor`, `paralegal` |
| `user.title` | string or null | yes | Display label only (Director, Team Lead...). It grants nothing; permissions do |
| `user.status` | string | yes | one of `active`, `suspended` |
| `user.permissions` | object | yes | What the person may do. Only keys that are `true` are granted; a missing key means not granted |
| `user.permissions.view_staff` | boolean |  |  |
| `user.permissions.onboard_paralegals` | boolean |  |  |
| `user.permissions.edit_paralegals` | boolean |  |  |
| `user.permissions.manage_paralegal_status` | boolean |  |  |
| `user.permissions.manage_paralegal_focus` | boolean |  |  |
| `user.permissions.manage_supervisors` | boolean |  |  |
| `user.permissions.manage_focus_areas` | boolean |  |  |
| `user.permissions.view_all_cases` | boolean |  |  |
| `user.permissions.view_focus_cases` | boolean |  |  |
| `user.permissions.create_cases` | boolean |  |  |
| `user.permissions.edit_cases` | boolean |  |  |
| `user.permissions.assign_cases` | boolean |  |  |
| `user.permissions.view_case_submissions` | boolean |  |  |
| `user.permissions.manage_case_submissions` | boolean |  |  |
| `user.permissions.view_paralegal_applications` | boolean |  |  |
| `user.permissions.manage_paralegal_applications` | boolean |  |  |

**Errors**

- `401` — No token (`UNAUTHORIZED`), a bad token (`INVALID_TOKEN`), or an expired one (`TOKEN_EXPIRED`: refresh, then retry).
- `403` — The account is suspended or has no staff profile.
- `503` — ServiceUnavailable (shared; see "Shared error responses")


### 2. `/forgot-password` — Forgot password

| | |
|---|---|
| Audience | **Public**: no login |
| Frame | AuthLayout (centred white card, like the sign-in form) |
| Status | **Built** (2026-12-17). Browser-checked against a stand-in server that serves the OpenAPI document's own examples and checks every request against it; not yet run against the live server. See `docs/screen-audit.md`. |
| Path | This app's own name for the documented workflow |
| Purpose | Ask for a password-reset link by email. |


**Actions and forms**

- Email a password-reset link — `POST /auth/forgot-password` · **Always answers the same way**, whether or not an account exists for the email (and even when the request is throttled), so it cannot be used to find out who has an account.

**Endpoints**


<a id="op-post-auth-forgot-password"></a>
#### `POST /auth/forgot-password` — Email a password-reset link

**Auth:** public (no token) · operationId `forgotPassword`

> **Always answers the same way**, whether or not an account exists for the email (and even when the request is throttled), so it cannot be used to find out who has an account.
> If the email belongs to an active staff member, they are sent a link to the frontend's `/reset-password` page. The one-time token is in the **#fragment** of that link, for example
> `https://app.example.com/reset-password#token=...`: read it from `location.hash`, then clear it from the address bar.
>
> Send `captcha_token` from the Cloudflare Turnstile widget (required in production). Limits: 10 requests per hour per address, and at most 3 emails per hour to any one email address.

**Request body** (`application/json`, required)

| Field | Type | Required | Notes |
|---|---|---|---|
| `email` | string (email) | yes | Trimmed and lower-cased. length 0–254 |
| `captcha_token` | string |  | From the Cloudflare Turnstile widget. Required in production. length 0–2048 |

**Response 200** — The same message in every case.

| `data` field | Type | Required | Notes |
|---|---|---|---|
| `message` | string | yes |  |

**Errors**

- `400` — BadRequest (shared; see "Shared error responses")
- `403` — Forbidden (shared; see "Shared error responses")
- `429` — TooManyRequests (shared; see "Shared error responses")
- `503` — ServiceUnavailable (shared; see "Shared error responses")


### 3. `/reset-password` — Reset password

| | |
|---|---|
| Audience | **Public**: no login |
| Frame | AuthLayout (centred white card, like the sign-in form) |
| Status | **Built** (2026-12-17). Browser-checked against a stand-in server that serves the OpenAPI document's own examples and checks every request against it; not yet run against the live server. See `docs/screen-audit.md`. |
| Link | Named by the backend: the link in its email, `/reset-password#token=…` |
| Purpose | Choose a new password with the link from your email. |


**Actions and forms**

- Choose a new password using the emailed link — `POST /auth/reset-password` · Send the `token` from the link (the part after `#token=`) and the new password.

**Endpoints**


<a id="op-post-auth-reset-password"></a>
#### `POST /auth/reset-password` — Choose a new password using the emailed link

**Auth:** public (no token) · operationId `resetPassword`

> Send the `token` from the link (the part after `#token=`) and the new password. The link works **once** and expires after a limited time.
> On success the person is **signed out everywhere** and gets a "your password was changed" email, and must log in with the new password.
>
> A bad new password is refused with `400 VALIDATION_ERROR` *before* the link is used up, so they can fix it and try again with the same link.
> A used, expired or made-up link gives `400 INVALID_TOKEN`: send them to "Forgot password" for a new one.
> Password rules: 12 to 128 characters, with an uppercase letter, a lowercase letter, a number and a symbol.

**Request body** (`application/json`, required)

| Field | Type | Required | Notes |
|---|---|---|---|
| `token` | string | yes | The one-time token from the emailed link: the part after `#token=`. length 16–512 |
| `new_password` | string (password) | yes | At least 12 characters with an uppercase letter, a lowercase letter, a number and a symbol. length 12–128 |

**Response 200** — Password changed.

| `data` field | Type | Required | Notes |
|---|---|---|---|
| `message` | string | yes |  |

**Errors**

- `400` — Invalid input (`VALIDATION_ERROR`, with details) or an invalid/used/expired link (`INVALID_TOKEN`).
- `429` — TooManyRequests (shared; see "Shared error responses")
- `503` — ServiceUnavailable (shared; see "Shared error responses")


### 4. `/accept-invite` — Accept invitation

| | |
|---|---|
| Audience | **Public**: no login |
| Frame | AuthLayout (centred white card, like the sign-in form) |
| Status | **Built.** Reads the one-time `#token`, clears it from the address bar, shows the password form and calls `POST /auth/accept-invite`. See [invitations.md](invitations.md). |
| Link | Named by the backend: the link in its email, `/accept-invite#token=…` |
| Purpose | Activate your account by choosing a password. |


**Actions and forms**

- Activate an invited account by choosing a password — `POST /auth/accept-invite` · For a person invited by a supervisor.

**Endpoints**


<a id="op-post-auth-accept-invite"></a>
#### `POST /auth/accept-invite` — Activate an invited account by choosing a password

**Auth:** public (no token) · operationId `acceptInvite`

> For a person invited by a supervisor. The invitation email links to the frontend's `/accept-invite` page with the token in the #fragment
> (`https://app.example.com/accept-invite#token=...`). Send that `token` with the password the person chose. **The supervisor never sees it.**
>
> It works once and expires after a limited time; if it has expired, a supervisor can send a new one. A re-sent invitation link works here too.
> On success the response includes the person's `email`, so the login form can be pre-filled. They then log in normally.
> Same password rules as resetting a password.

**Request body** (`application/json`, required)

| Field | Type | Required | Notes |
|---|---|---|---|
| `token` | string | yes | The one-time token from the emailed link: the part after `#token=`. length 16–512 |
| `new_password` | string (password) | yes | At least 12 characters with an uppercase letter, a lowercase letter, a number and a symbol. length 12–128 |

**Response 200** — Account activated.

| `data` field | Type | Required | Notes |
|---|---|---|---|
| `email` | string (email) | yes |  |
| `message` | string | yes |  |

**Errors**

- `400` — Invalid input (`VALIDATION_ERROR`) or an invalid/used/expired link (`INVALID_TOKEN`).
- `429` — TooManyRequests (shared; see "Shared error responses")
- `503` — ServiceUnavailable (shared; see "Shared error responses")


### 5. `/submit` — Submit a case

| | |
|---|---|
| Audience | **Public**: no login |
| Frame | PublicLayout (wide page with a "Staff sign in" link) |
| Status | **Built** (2026-12-17). Browser-checked against a stand-in server that serves the OpenAPI document's own examples and checks every request against it; not yet run against the live server. See `docs/screen-audit.md`. |
| Path | This app's own name for the documented workflow |
| Purpose | The open case-submission form. No login is needed. |

**Shows**

- The focus areas for the case-submission form (no login) — `GET /public/focus-areas` · Only **active** focus areas, sorted by name, and only `id`, `name` and `description`.

**Actions and forms**

- Step 1 (only with files): get upload links — `POST /public/submissions/uploads` · Declare the files you are going to attach.
- Submit a case — `POST /public/submissions` · The case itself.

**Endpoints**


<a id="op-get-public-focus-areas"></a>
#### `GET /public/focus-areas` — The focus areas for the case-submission form (no login)

**Auth:** public (no token) · operationId `listPublicFocusAreas`

> Only **active** focus areas, sorted by name, and only `id`, `name` and `description`. Send the chosen `id` as `focus_area_id` when submitting a case (or `null` for "not sure").
> The answer may be cached for a minute. The `description` is public, so staff must not put internal notes in it. Limit: 60 requests per minute per address.

**Response 200** — The active focus areas.

| `data` field | Type | Required | Notes |
|---|---|---|---|
| `focus_areas` | array of objects | yes |  |
| `focus_areas[].id` | string (uuid) | yes |  |
| `focus_areas[].name` | string | yes |  |
| `focus_areas[].description` | string or null | yes |  |

**Errors**

- `429` — TooManyRequests (shared; see "Shared error responses")


<a id="op-post-public-submissions-uploads"></a>
#### `POST /public/submissions/uploads` — Step 1 (only with files): get upload links

**Auth:** public (no token) · operationId `createSubmissionUploads`

> Declare the files you are going to attach. Nothing is stored yet. You get a `submission_id` and one upload link per file.
>
> Limits: at most 10 files and 50 MB in total. Documents and images up to 10 MB each, voice notes up to 25 MB.
>
> **Then upload each file:** `PUT` the raw file to `upload.url` with `Content-Type` set to `upload.content_type` exactly
> (no `;codecs=` or `;charset=` parameters). Links last 2 hours and only work for that file's path. No other headers are needed.
> The storage bucket itself refuses files over 25 MB and types that are not on the allowed list (HTTP 400).
>
> **CAPTCHA:** send `captcha_token` from the Cloudflare Turnstile widget. Required in production.
>
> **Retry safely:** send an `Idempotency-Key` header. If the answer is lost, a retry with the same key returns the **original answer** (remembered for 1 hour) instead of doing the work twice.

**Parameters**

| Field | Type | Required | Notes |
|---|---|---|---|
| `Idempotency-Key` | string (header) |  | Makes the request safe to retry; see "Conventions" above. |

**Request body** (`application/json`, required)

| Field | Type | Required | Notes |
|---|---|---|---|
| `captcha_token` | string |  | From the Cloudflare Turnstile widget. Required in production. length 0–2048 |
| `files` | array of objects | yes | 1–10 items |
| `files[].name` | string | yes | The original file name, for display. The storage path uses a cleaned-up version. length 1–255 |
| `files[].kind` | string | yes | one of `document`, `image`, `audio` |
| `files[].mime_type` | string | yes | Exactly this value, no parameters. documents: application/pdf, application/msword, application/vnd.openxmlformats-officedocument.wordprocessingml.document, text/plain; images: image/jpeg, image/png, image/webp, image/heic, image/heif; audio (voice notes): audio/mpeg, audio/mp4, audio/x-m4a, audio/m4a, audio/webm, audio/wav, audio/x-wav, audio/ogg. Must fit the kind. one of `application/pdf`, `application/msword`, `application/vnd.openxmlformats-officedocument.wordprocessingml.document`, `text/plain`, `image/jpeg`, `image/png`, `image/webp`, `image/heic`, `image/heif`, `audio/mpeg`, `audio/mp4`, `audio/x-m4a`, `audio/m4a`, `audio/webm`, `audio/wav`, `audio/x-wav`, `audio/ogg` |
| `files[].size_bytes` | integer | yes | Exact size. Documents and images up to 10 MB, audio up to 25 MB. 1…∞ |
| `files[].duration_seconds` | integer |  | Voice notes only. 1…7200 |

**Response 200** — Upload links.

| `data` field | Type | Required | Notes |
|---|---|---|---|
| `submission_id` | string (uuid) | yes | Send this back when you submit |
| `expires_in_seconds` | integer | yes |  |
| `files` | array of objects | yes |  |
| `files[].file_id` | string (uuid) | yes |  |
| `files[].path` | string | yes | Send this back, unchanged, in `files[].path` when you submit |
| `files[].kind` | string | yes | one of `document`, `image`, `audio` |
| `files[].mime_type` | string | yes |  |
| `files[].size_bytes` | integer | yes |  |
| `files[].upload` | object | yes |  |
| `files[].upload.method` | `"PUT"` | yes |  |
| `files[].upload.url` | string (uri) | yes | The full one-time upload URL; it already contains the token |
| `files[].upload.token` | string | yes |  |
| `files[].upload.content_type` | string | yes | Use exactly this as the `Content-Type` header when uploading |

**Errors**

- `400` — BadRequest (shared; see "Shared error responses")
- `403` — Forbidden (shared; see "Shared error responses")
- `409` — IdempotencyInProgress (shared; see "Shared error responses")
- `422` — IdempotencyKeyReused (shared; see "Shared error responses")
- `429` — TooManyRequests (shared; see "Shared error responses")
- `503` — ServiceUnavailable (shared; see "Shared error responses")


<a id="op-post-public-submissions"></a>
#### `POST /public/submissions` — Submit a case

**Auth:** public (no token) · operationId `submitCase`

> The case itself. With files, first call `/public/submissions/uploads`, upload the files, then send the same `submission_id` and the files here.
>
> **Returns the `reference` and the `access_code` once. The code cannot be shown again** (only a hash is stored). Make the person save both.
>
> Both an email and a phone number are required (the firm contacts people by email and SMS). The phone number must include the country code.
> Country and state are required for the person and for the incident. `consent.version` must equal the current notice version,
> otherwise `400` with a detail on `consent.version`: reload the page and show the new notice.
>
> The `website` field is a honeypot: hide it from people and leave it empty.
> Unknown fields are ignored. Successful submissions are limited to 5 per hour per address; mistakes do not use that up.
>
> **Retry safely:** send an `Idempotency-Key` header. If the answer is lost, a retry with the same key returns the **original answer** (remembered for 1 hour) instead of doing the work twice.

**Parameters**

| Field | Type | Required | Notes |
|---|---|---|---|
| `Idempotency-Key` | string (header) |  | Makes the request safe to retry; see "Conventions" above. |

**Request body** (`application/json`, required)

| Field | Type | Required | Notes |
|---|---|---|---|
| `submission_id` | string (uuid) |  | From the uploads step. Required only when `files` is not empty |
| `captcha_token` | string |  | From the Cloudflare Turnstile widget. Required in production. length 0–2048 |
| `website` | string |  | Honeypot. Hide it from people and leave it empty; anything in it is refused. length 0–0 |
| `submitter` | object | yes |  |
| `submitter.type` | string | yes | one of `individual`, `on_behalf_of_someone`, `community_or_group`, `organization` |
| `submitter.name` | string | yes | Full name of the person submitting. length 2–255 |
| `submitter.organization_name` | string or null |  | Required when type is `community_or_group` or `organization`. length 2–255 |
| `submitter.relationship` | string | yes | Their relationship to the matter. one of `self`, `family_member`, `friend`, `witness`, `community_representative`, `organization_representative`, `other` |
| `submitter.email` | string (email) | yes | Required. Trimmed and lower-cased. length 0–254 |
| `submitter.phone` | string | yes | Required. A real number including the country code (+234...). Spaces are fine; it is stored as E.164. length 0–32 |
| `submitter.preferred_contact_method` | string | yes | one of `email`, `phone_call`, `sms`, `whatsapp` |
| `submitter.preferred_language` | string |  | A language code such as `en`, `fr`, `yo`. default `"en"`. pattern `^[A-Za-z]{2,3}(-[A-Za-z]{2,4})?$` |
| `submitter.safe_to_leave_message` | boolean |  | May we leave a message or voicemail?. default `false` |
| `submitter.country` | string | yes | ISO 3166-1 alpha-2 country code, for example `NG`, `GH`, `KE`. Any letter case; stored upper case. Must be a real country. pattern `^[A-Za-z]{2}$` |
| `submitter.state` | string | yes | State or region. Free text. length 2–100 |
| `submitter.city` | string or null |  | City or community. Optional. length 2–100 |
| `matter` | object | yes |  |
| `matter.title` | string | yes | length 5–200 |
| `matter.description` | string | yes | What happened, in the person's own words. length 20–10000 |
| `matter.focus_area_id` | string or null (uuid) |  | `null` means "not sure": staff will decide. (A public list of focus areas is not available yet.) |
| `matter.incident` | object | yes | Where it happened. Often different from where the person lives, and it decides jurisdiction |
| `matter.incident.date` | string or null (date) |  | Not in the future |
| `matter.incident.ongoing` | boolean |  | default `false` |
| `matter.incident.country` | string | yes | ISO 3166-1 alpha-2 country code, for example `NG`, `GH`, `KE`. Any letter case; stored upper case. Must be a real country. pattern `^[A-Za-z]{2}$` |
| `matter.incident.state` | string | yes | length 2–100 |
| `matter.incident.city` | string or null |  | length 2–100 |
| `matter.other_parties` | string or null |  | People or organizations on the other side. Used for the conflict-of-interest check. length 0–2000 |
| `matter.is_urgent` | boolean |  | default `false` |
| `matter.urgency_reason` | string or null |  | length 0–1000 |
| `matter.deadline_date` | string or null (date) |  | A court date or deadline. Not in the past |
| `matter.safety_concern` | boolean |  | Is anyone in immediate danger? Triggers same-day triage. default `false` |
| `matter.safety_details` | string or null |  | length 0–2000 |
| `matter.already_in_court` | boolean |  | default `false` |
| `matter.prior_actions` | string or null |  | Police report, earlier lawyer, court name and case number. length 0–2000 |
| `matter.people_affected` | integer or null |  | 1…1000000 |
| `matter.desired_outcome` | string or null |  | length 0–2000 |
| `consent` | object | yes |  |
| `consent.version` | string | yes | The privacy-notice version the person saw. Must equal the server's current version. length 1–50 |
| `consent.acknowledged_no_attorney_client` | `true` | yes | The person acknowledges that submitting does not create a lawyer-client relationship. Must be `true` |
| `consent.consent_to_contact` | `true` | yes | The person agrees to be contacted by email and phone about the submission. Must be `true` |
| `files` | array of objects |  | Files already uploaded with the links from step 1. At most 10, 50 MB in total. 0–10 items. default `[]` |
| `files[].path` | string | yes | Exactly the `path` returned in step 1. length 0–500 |
| `files[].kind` | string | yes | one of `document`, `image`, `audio` |
| `files[].original_name` | string | yes | length 1–255 |
| `files[].mime_type` | string | yes | one of `application/pdf`, `application/msword`, `application/vnd.openxmlformats-officedocument.wordprocessingml.document`, `text/plain`, `image/jpeg`, `image/png`, `image/webp`, `image/heic`, `image/heif`, `audio/mpeg`, `audio/mp4`, `audio/x-m4a`, `audio/m4a`, `audio/webm`, `audio/wav`, `audio/x-wav`, `audio/ogg` |
| `files[].size_bytes` | integer | yes | Must match the uploaded file exactly. 1…∞ |
| `files[].duration_seconds` | integer |  | 1…7200 |

**Response 201** — Received.

| `data` field | Type | Required | Notes |
|---|---|---|---|
| `reference` | string | yes | pattern `^CD-\d{4}-[A-HJ-NP-Z2-9]{6}$` |
| `access_code` | string | yes | Shown ONCE. It cannot be recovered. pattern `^[A-HJ-NP-Z2-9]{4}(-[A-HJ-NP-Z2-9]{4}){3}$` |
| `notice` | string | yes |  |

**Errors**

- `400` — BadRequest (shared; see "Shared error responses")
- `403` — Forbidden (shared; see "Shared error responses")
- `409` — This `submission_id` was already used. It is also `IDEMPOTENCY_IN_PROGRESS` when another request with the same `Idempotency-Key` is still running: wait `Retry-After` seconds and retry with the same key.
- `413` — The request body is larger than 1 MB.
- `422` — IdempotencyKeyReused (shared; see "Shared error responses")
- `429` — TooManyRequests (shared; see "Shared error responses")
- `503` — ServiceUnavailable (shared; see "Shared error responses")


### 6. `/submit/status` — Check on a submission

| | |
|---|---|
| Audience | **Public**: no login |
| Frame | PublicLayout (wide page with a "Staff sign in" link) |
| Status | **Built** (2026-12-17). Browser-checked against a stand-in server that serves the OpenAPI document's own examples and checks every request against it; not yet run against the live server. See `docs/screen-audit.md`. |
| Path | This app's own name for the documented workflow |
| Purpose | Check how a submission is going, with its reference and access code. |


**Actions and forms**

- Check on a submission — `POST /public/submissions/status` · With the reference and access code the person was given.

**Endpoints**


<a id="op-post-public-submissions-status"></a>
#### `POST /public/submissions/status` — Check on a submission

**Auth:** public (no token) · operationId `getSubmissionStatus`

> With the reference and access code the person was given. A `POST` (not a `GET`) so the codes never appear in URLs or server logs.
> The reference and code are accepted in any letter case; the code with or without dashes and spaces.
> A wrong reference and a wrong code are indistinguishable (`404`). No CAPTCHA, but limited to 20 checks per 15 minutes per address.
>
> Statuses: `received`, `under_review`, `accepted`, `declined`. `message` is an optional note written by staff for the person.

**Request body** (`application/json`, required)

| Field | Type | Required | Notes |
|---|---|---|---|
| `reference` | string | yes | Any letter case |
| `access_code` | string | yes | Any letter case, with or without dashes and spaces. 16 letters and numbers. length 0–40 |

**Response 200** — The status.

| `data` field | Type | Required | Notes |
|---|---|---|---|
| `reference` | string | yes |  |
| `status` | string | yes | one of `received`, `under_review`, `accepted`, `declined` |
| `submitted_at` | string (date-time) | yes |  |
| `updated_at` | string (date-time) | yes |  |
| `message` | string or null | yes | An optional note written by staff for the person |

**Errors**

- `400` — BadRequest (shared; see "Shared error responses")
- `404` — No submission matches that reference and access code.
- `429` — TooManyRequests (shared; see "Shared error responses")


### 7. `/apply` — Apply to become a paralegal

| | |
|---|---|
| Audience | **Public**: no login |
| Frame | PublicLayout (wide page with a "Staff sign in" link) |
| Status | **Built** (2026-12-17). Browser-checked against a stand-in server that serves the OpenAPI document's own examples and checks every request against it; not yet run against the live server. See `docs/screen-audit.md`. |
| Path | This app's own name for the documented workflow |
| Purpose | The open application form for people who want to become paralegals. |

**Shows**

- The focus areas for the case-submission form (no login) — `GET /public/focus-areas` · Only **active** focus areas, sorted by name, and only `id`, `name` and `description`.

**Actions and forms**

- Step 1: get upload links (a CV is required) — `POST /public/applications/uploads` · Declare the files you are going to attach.
- Step 2: submit the application — `POST /public/applications` · The application itself.

**Endpoints**

- `GET /public/focus-areas` — The focus areas for the case-submission form (no login): described in full [above](#op-get-public-focus-areas).

<a id="op-post-public-applications-uploads"></a>
#### `POST /public/applications/uploads` — Step 1: get upload links (a CV is required)

**Auth:** public (no token) · operationId `createApplicationUploads`

> Declare the files you are going to attach. **A CV is required, so every application starts here.** Nothing is stored yet. You get an `application_id` and one upload link per file.
>
> Limits: at most 5 files and 30 MB in total, 10 MB each. **Exactly one** file must have `kind: "cv"`; the others are `certificate` or `other`. PDF, Word and images (JPEG, PNG, WebP, HEIC) only.
>
> **Then upload each file:** `PUT` the raw file to `upload.url` with `Content-Type` set to `upload.content_type` exactly. Links last 2 hours and only work for that file's path. No other headers are needed.
>
> **CAPTCHA:** send `captcha_token` from the Cloudflare Turnstile widget. Required in production.
>
> **Retry safely:** send an `Idempotency-Key` header. If the answer is lost, a retry with the same key returns the **original answer** (remembered for 1 hour) instead of doing the work twice.

**Parameters**

| Field | Type | Required | Notes |
|---|---|---|---|
| `Idempotency-Key` | string (header) |  | Makes the request safe to retry; see "Conventions" above. |

**Request body** (`application/json`, required)

| Field | Type | Required | Notes |
|---|---|---|---|
| `captcha_token` | string |  | From the Cloudflare Turnstile widget. Required in production. length 0–2048 |
| `files` | array of objects | yes | Exactly one must have `kind: "cv"`. 1–5 items |
| `files[].name` | string | yes | The original file name, for display. The server makes a storage-safe version for the path. length 1–255 |
| `files[].kind` | string | yes | Exactly one file must be the `cv`. one of `cv`, `certificate`, `other` |
| `files[].mime_type` | string | yes | No `;charset=` or other parameters. one of `application/pdf`, `application/msword`, `application/vnd.openxmlformats-officedocument.wordprocessingml.document`, `image/jpeg`, `image/png`, `image/webp`, `image/heic`, `image/heif` |
| `files[].size_bytes` | integer | yes | Exact size. At most 10 MB each and 30 MB in total. 1…∞ |

**Response 200** — Upload links.

| `data` field | Type | Required | Notes |
|---|---|---|---|
| `application_id` | string (uuid) | yes | Send this back when you submit |
| `expires_in_seconds` | integer | yes |  |
| `files` | array of objects | yes |  |
| `files[].file_id` | string (uuid) | yes |  |
| `files[].path` | string | yes | Send this back, unchanged, in `files[].path` when you submit |
| `files[].kind` | string | yes | one of `cv`, `certificate`, `other` |
| `files[].mime_type` | string | yes |  |
| `files[].size_bytes` | integer | yes |  |
| `files[].upload` | object | yes |  |
| `files[].upload.method` | `"PUT"` | yes |  |
| `files[].upload.url` | string (uri) | yes | The full one-time upload URL; it already contains the token |
| `files[].upload.token` | string | yes |  |
| `files[].upload.content_type` | string | yes | Use exactly this as the `Content-Type` header when uploading |

**Errors**

- `400` — BadRequest (shared; see "Shared error responses")
- `403` — Forbidden (shared; see "Shared error responses")
- `409` — IdempotencyInProgress (shared; see "Shared error responses")
- `422` — IdempotencyKeyReused (shared; see "Shared error responses")
- `429` — TooManyRequests (shared; see "Shared error responses")
- `503` — ServiceUnavailable (shared; see "Shared error responses")


<a id="op-post-public-applications"></a>
#### `POST /public/applications` — Step 2: submit the application

**Auth:** public (no token) · operationId `submitApplication`

> The application itself. First call `/public/applications/uploads`, upload the files, then send the same `application_id` and the files here.
>
> **Returns the `reference` and the `access_code` once. The code cannot be shown again** (only a hash is stored). Make the person save both: they are how they check on, or withdraw, the application.
>
> Needs: contact details (both an email and a phone number **with the country code**), country and state, 1 to 10 languages, 1 to 5 focus areas (from `GET /public/focus-areas`), exactly **two referees** (different people, neither the applicant), the four declarations (all must be `true`) and the privacy notice. `consent.version` must equal the current notice version, otherwise `400` with a detail on `consent.version`: reload the page and show the new notice.
>
> Only **one application per email can be in progress** at a time (`409` otherwise); a person can apply again once the earlier one is decided or withdrawn. Nobody is contacted automatically: referee details are only stored.
>
> The `website` field is a honeypot: hide it from people and leave it empty. Unknown fields are ignored. Successful applications are limited to 5 per hour per address; mistakes do not use that up.
>
> **Retry safely:** send an `Idempotency-Key` header. If the answer is lost, a retry with the same key returns the **original answer** (remembered for 1 hour) instead of doing the work twice.

**Parameters**

| Field | Type | Required | Notes |
|---|---|---|---|
| `Idempotency-Key` | string (header) |  | Makes the request safe to retry; see "Conventions" above. |

**Request body** (`application/json`, required)

| Field | Type | Required | Notes |
|---|---|---|---|
| `application_id` | string (uuid) | yes | From step 1 (`/public/applications/uploads`) |
| `captcha_token` | string |  | From the Cloudflare Turnstile widget. Required in production. length 0–2048 |
| `website` | string |  | Honeypot. Hide it from people and leave it empty. length 0–0 |
| `applicant` | object | yes |  |
| `applicant.full_name` | string | yes | length 2–255 |
| `applicant.email` | string (email) | yes | Stored lower-case |
| `applicant.phone` | string | yes | A real phone number **with the country code**. Stored as E.164. length 0–32 |
| `applicant.country` | string | yes | ISO 3166-1 alpha-2 country code. Any letter case; stored upper case. Must be a real country. pattern `^[A-Za-z]{2}$` |
| `applicant.state` | string | yes | State or region. length 2–100 |
| `applicant.city` | string or null |  | Optional, but at least 2 characters when given. length 2–100 |
| `applicant.languages` | array of string | yes | Language codes such as `en`, `fr`, `yo`, `ig`, `ha`. Stored lower-case. 1–10 items |
| `education` | object | yes | Highest education |
| `education.level` | string | yes | one of `secondary`, `diploma`, `bachelors`, `masters`, `doctorate`, `other` |
| `education.field` | string or null |  | Field of study. Optional, at least 2 characters when given. length 2–150 |
| `education.institution` | string | yes | length 2–200 |
| `education.year` | integer | yes | Year completed (or expected). 1950…2100 |
| `legal` | object | yes |  |
| `legal.qualification` | string | yes | one of `qualified_lawyer`, `law_graduate`, `law_student`, `paralegal_certificate`, `none` |
| `legal.credentials` | string or null |  | Licence or bar number, awarding body, year. length 0–2000 |
| `experience` | object | yes |  |
| `experience.years` | integer | yes | 0…60 |
| `experience.summary` | string | yes | length 20–5000 |
| `availability` | object | yes |  |
| `availability.type` | string | yes | one of `full_time`, `part_time`, `volunteer`, `flexible` |
| `availability.available_from` | string or null |  | `YYYY-MM-DD`. From yesterday up to two years ahead. Optional. pattern `^\d{4}-\d{2}-\d{2}$` |
| `focus_area_ids` | array of string (uuid) | yes | The focus areas they want to work in (ids from `GET /public/focus-areas`). 1–5 items |
| `referees` | array of objects | yes | Exactly two people outside the firm. They must be different people, and neither can be the applicant. Nobody is contacted automatically. 2–2 items |
| `referees[].full_name` | string | yes | length 2–255 |
| `referees[].email` | string (email) | yes |  |
| `referees[].phone` | string or null |  | Optional. With the country code when given. length 0–32 |
| `referees[].relationship` | string | yes | For example "Former supervisor". length 2–100 |
| `referees[].organization` | string or null |  | Optional, at least 2 characters when given. length 2–200 |
| `declarations` | object | yes | All four must be `true`, or the form is refused |
| `declarations.truthful` | `true` | yes | Everything written is true |
| `declarations.confidentiality` | `true` | yes | Agrees to keep client information confidential |
| `declarations.conflict_of_interest` | `true` | yes | Has disclosed any conflict of interest (use `conflict_details` to describe one) |
| `declarations.background_check` | `true` | yes | Agrees to a background check if selected |
| `declarations.conflict_details` | string or null |  | Anything they want to disclose about a possible conflict of interest. length 0–2000 |
| `consent` | object | yes |  |
| `consent.version` | string | yes | The version of the privacy notice that was shown. Must equal the current one. length 1–50 |
| `consent.privacy_accepted` | `true` | yes | Agrees to the privacy notice |
| `files` | array of objects | yes | Exactly what step 1 returned, one entry per uploaded file. Exactly one `cv`. At most 30 MB in total. The database checks that each file really is in storage with the declared size and type. 1–5 items |
| `files[].path` | string | yes | `path` from step 1, unchanged. It must start with this `application_id`. length 0–500. pattern `^[0-9a-f-]{36}/[A-Za-z0-9._-]{1,200}$` |
| `files[].kind` | string | yes | one of `cv`, `certificate`, `other` |
| `files[].original_name` | string | yes | length 1–255 |
| `files[].mime_type` | string | yes | one of `application/pdf`, `application/msword`, `application/vnd.openxmlformats-officedocument.wordprocessingml.document`, `image/jpeg`, `image/png`, `image/webp`, `image/heic`, `image/heif` |
| `files[].size_bytes` | integer | yes | At most 10 MB. 1…∞ |

**Response 201** — Received.

| `data` field | Type | Required | Notes |
|---|---|---|---|
| `reference` | string | yes | pattern `^PA-\d{4}-[A-HJ-NP-Z2-9]{6}$` |
| `access_code` | string | yes | Shown ONCE. It cannot be recovered. pattern `^[A-HJ-NP-Z2-9]{4}(-[A-HJ-NP-Z2-9]{4}){3}$` |
| `notice` | string | yes |  |

**Errors**

- `400` — BadRequest (shared; see "Shared error responses")
- `403` — Forbidden (shared; see "Shared error responses")
- `409` — An application for this email is already being reviewed (`CONFLICT`), or this `application_id` was already submitted. It is also `IDEMPOTENCY_IN_PROGRESS` when another request with the same `Idempotency-Key` is still running: wait `Retry-After` seconds and retry with the same key.
- `413` — The request body is larger than 1 MB.
- `422` — IdempotencyKeyReused (shared; see "Shared error responses")
- `429` — TooManyRequests (shared; see "Shared error responses")
- `503` — ServiceUnavailable (shared; see "Shared error responses")


### 8. `/apply/status` — Check on an application

| | |
|---|---|
| Audience | **Public**: no login |
| Frame | PublicLayout (wide page with a "Staff sign in" link) |
| Status | **Built** (2026-12-17). Browser-checked against a stand-in server that serves the OpenAPI document's own examples and checks every request against it; not yet run against the live server. See `docs/screen-audit.md`. |
| Path | This app's own name for the documented workflow |
| Purpose | Check on, or withdraw, an application with its reference and access code. |


**Actions and forms**

- Check on an application — `POST /public/applications/status` · With the reference and access code the applicant was given.
- Withdraw an application — `POST /public/applications/withdraw` · The applicant withdraws their own application, with the same reference and access code as the status check.

**Endpoints**


<a id="op-post-public-applications-status"></a>
#### `POST /public/applications/status` — Check on an application

**Auth:** public (no token) · operationId `getApplicationStatus`

> With the reference and access code the applicant was given. A `POST` (not a `GET`) so the codes never appear in URLs or server logs.
> The reference and code are accepted in any letter case; the code with or without dashes and spaces.
> A wrong reference and a wrong code are indistinguishable (`404`). No CAPTCHA, but status checks and withdrawals share a limit of 20 per 15 minutes per address.
>
> `status` is one of `received`, `under_review`, `accepted`, `not_successful`, `withdrawn`. The applicant never sees internal notes or reasons: `message` is an optional note written by staff for them. `can_withdraw` is `true` while the application has not been decided.

**Request body** (`application/json`, required)

| Field | Type | Required | Notes |
|---|---|---|---|
| `reference` | string | yes | Any letter case. Starts with `PA-` |
| `access_code` | string | yes | Any letter case, with or without dashes and spaces. 16 letters and numbers. length 0–40 |

**Response 200** — The status.

| `data` field | Type | Required | Notes |
|---|---|---|---|
| `reference` | string | yes |  |
| `status` | string | yes | one of `received`, `under_review`, `accepted`, `not_successful`, `withdrawn` |
| `submitted_at` | string (date-time) | yes |  |
| `updated_at` | string (date-time) | yes |  |
| `message` | string or null | yes | An optional note written by staff for the applicant |
| `can_withdraw` | boolean | yes | `true` while the application has not been decided |

**Errors**

- `400` — BadRequest (shared; see "Shared error responses")
- `404` — No application matches that reference and access code.
- `429` — TooManyRequests (shared; see "Shared error responses")


<a id="op-post-public-applications-withdraw"></a>
#### `POST /public/applications/withdraw` — Withdraw an application

**Auth:** public (no token) · operationId `withdrawApplication`

> The applicant withdraws their own application, with the same reference and access code as the status check. Only an application that has **not been decided** can be withdrawn (`409` once it is accepted, rejected or already withdrawn). It cannot be undone: they would have to apply again.
> A wrong reference and a wrong code are indistinguishable (`404`). Shares its limit with the status check.

**Request body** (`application/json`, required)

| Field | Type | Required | Notes |
|---|---|---|---|
| `reference` | string | yes | Any letter case. Starts with `PA-` |
| `access_code` | string | yes | Any letter case, with or without dashes and spaces. 16 letters and numbers. length 0–40 |

**Response 200** — Withdrawn.

| `data` field | Type | Required | Notes |
|---|---|---|---|
| `reference` | string | yes |  |
| `status` | `"withdrawn"` | yes |  |

**Errors**

- `400` — BadRequest (shared; see "Shared error responses")
- `404` — No application matches that reference and access code.
- `409` — This application has already been decided, so it can no longer be withdrawn.
- `429` — TooManyRequests (shared; see "Shared error responses")


## 4. Staff routes

Everything here is inside `RequireAuth` (sign-in) and `Layout` (sidebar + top bar), and each page is wrapped in `RequireAccess` (permission check). The server enforces the same rules whatever the client shows. The rules come from one table, `src/abilities.ts`; how the sidebar treats an item a person may not open (link, greyed with a reason, or not shown) and the gaps are in [permissions.md](permissions.md).

### 9. `/dashboard` — Dashboard

| | |
|---|---|
| Audience | **Staff**: signed in (`RequireAuth`) |
| Frame | Layout (sidebar + top bar) |
| Access | any signed-in staff member (the server decides which rows they see) |
| Sidebar | yes |
| Status | Working (the existing case list) |

**Shows**

- The cases you may see — `GET /cases` · Any signed-in staff member.
- List focus areas — `GET /focus-areas` · Any active staff member (paralegals too).

**Filters and search** (query parameters the list accepts)

- `status` — `open` / `on_hold` / `closed`  _(GET /cases)_
- `focus_area_id` — string (uuid)  _(GET /cases)_
- `urgent` — boolean. `true`: only urgent cases. `false`: only the others.  _(GET /cases)_
- `safety` — boolean. `true`: only cases with a safety concern. `false`: only the others.  _(GET /cases)_
- `assigned_to` — string (uuid) or `me`. A staff id, or `me`. Cases that person works on, as lead or in support.  _(GET /cases)_
- `no_lead` — boolean. `true`: only cases nobody leads yet. `false`: only cases that have a lead.  _(GET /cases)_
- `q` — string. Search in title, client name, client email and reference, any letter case.  _(GET /cases)_
- `sort` — `newest` / `oldest` / `priority` / `deadline`  _(GET /cases)_
- `active` — boolean. `true`: only active. `false`: only retired. Omit for all.  _(GET /focus-areas)_

**Paging:** server-paged (`page`, `limit`; the client follows `pagination` and never re-slices).

**Endpoints**


<a id="op-get-cases"></a>
#### `GET /cases` — The cases you may see

**Auth:** signed-in staff (`Authorization: Bearer`) · operationId `listCases`

> Any signed-in staff member. **You only get the cases you may see**: every case with `view_all_cases` (supervisors), plus the cases you are assigned to, plus the cases in your own focus areas with `view_focus_cases` (paralegals). Everyone else gets an empty list. A page past the end is `200` with an empty `cases` and the real `total`.
> `q` searches the title, the client's name and email, and the reference (at least 2 characters).
>
> Filters combine (all must match): `status`, `focus_area_id`, `urgent`, `safety` (true or false), `assigned_to` (a staff id, or `me` for **My cases**), and `no_lead=true` for the cases nobody leads yet (a supervisor's "needs assigning" list).
> `sort`: `newest` (default), `oldest`, `priority` (safety concerns first, then urgent ones, oldest first within each group) or `deadline` (the nearest deadline first, cases without one last).

**Parameters**

| Field | Type | Required | Notes |
|---|---|---|---|
| `status` | string (query) |  | one of `open`, `on_hold`, `closed` |
| `focus_area_id` | string (uuid) (query) |  |  |
| `urgent` | boolean (query) |  | `true`: only urgent cases. `false`: only the others |
| `safety` | boolean (query) |  | `true`: only cases with a safety concern. `false`: only the others |
| `assigned_to` | string (uuid) or `me` (query) |  | A staff id, or `me`. Cases that person works on, as lead or in support |
| `no_lead` | boolean (query) |  | `true`: only cases nobody leads yet. `false`: only cases that have a lead |
| `q` | string (query) |  | Search in title, client name, client email and reference, any letter case. length 2–100 |
| `sort` | string (query) |  | one of `newest`, `oldest`, `priority`, `deadline`. default `"newest"` |
| `page` | integer (query) |  | 1…∞. default `1` |
| `limit` | integer (query) |  | 1…100. default `20` |

**Response 200** — One page of cases.

| `data` field | Type | Required | Notes |
|---|---|---|---|
| `cases` | array of objects | yes |  |
| `cases[].id` | string (uuid) | yes |  |
| `cases[].reference` | string | yes |  |
| `cases[].status` | string | yes | one of `open`, `on_hold`, `closed` |
| `cases[].outcome` | string or null | yes | How it ended. Only a closed case has one. one of `resolved`, `settled`, `withdrawn`, `referred_out`, `not_pursued`, `other`, `null` |
| `cases[].title` | string | yes |  |
| `cases[].client_name` | string | yes |  |
| `cases[].organization_name` | string or null | yes | Filled for `community_or_group` and `organization` clients |
| `cases[].focus_area` | object | yes |  |
| `cases[].focus_area.id` | string (uuid) | yes |  |
| `cases[].focus_area.name` | string | yes |  |
| `cases[].focus_area.active` | boolean | yes | `false` = retired |
| `cases[].is_urgent` | boolean | yes | As a person judged it (a supervisor or paralegal sets this) |
| `cases[].safety_concern` | boolean | yes | There is a safety concern: treat these first |
| `cases[].deadline_date` | string or null | yes | `YYYY-MM-DD` |
| `cases[].lead` | object | yes | Who leads the case. `null` = nobody yet |
| `cases[].lead.id` | string (uuid) or null | yes |  |
| `cases[].lead.full_name` | string or null | yes |  |
| `cases[].assignees` | array of objects | yes | Everyone on the case, the lead first |
| `cases[].assignees[].id` | string (uuid) | yes |  |
| `cases[].assignees[].full_name` | string or null | yes |  |
| `cases[].assignees[].role` | string | yes | one of `lead`, `support` |
| `cases[].created_at` | string (date-time) | yes |  |
| `cases[].updated_at` | string (date-time) | yes |  |
| `cases[].closed_at` | string or null (date-time) | yes |  |
| `pagination` | object | yes |  |
| `pagination.page` | integer | yes |  |
| `pagination.limit` | integer | yes |  |
| `pagination.total` | integer | yes | Everything that matches, across all pages |
| `pagination.total_pages` | integer | yes |  |

**Errors**

- `400` — BadRequest (shared; see "Shared error responses")
- `401` — Unauthorized (shared; see "Shared error responses")
- `403` — PermissionDenied (shared; see "Shared error responses")


<a id="op-get-focus-areas"></a>
#### `GET /focus-areas` — List focus areas

**Auth:** signed-in staff (`Authorization: Bearer`) · operationId `listFocusAreas`

> Any active staff member (paralegals too). Sorted by name. Use `?active=true` for a picker; without a filter retired ones are included.

**Parameters**

| Field | Type | Required | Notes |
|---|---|---|---|
| `active` | boolean (query) |  | `true`: only active. `false`: only retired. Omit for all |

**Response 200** — The focus areas.

| `data` field | Type | Required | Notes |
|---|---|---|---|
| `focus_areas` | array of objects | yes |  |
| `focus_areas[].id` | string (uuid) | yes |  |
| `focus_areas[].name` | string | yes | 2 to 100 characters, unique ignoring letter case |
| `focus_areas[].description` | string or null | yes | Shown publicly on the case-submission form |
| `focus_areas[].active` | boolean | yes | `false` = retired |
| `focus_areas[].created_at` | string (date-time) | yes |  |

**Errors**

- `400` — BadRequest (shared; see "Shared error responses")
- `401` — Unauthorized (shared; see "Shared error responses")
- `403` — PermissionDenied (shared; see "Shared error responses")


### 10. `/cases` — Cases

| | |
|---|---|
| Audience | **Staff**: signed in (`RequireAuth`) |
| Frame | Layout (sidebar + top bar) |
| Access | any signed-in staff member (the server decides which rows they see) |
| Sidebar | yes |
| Status | Working (the existing case list) |

**Shows**

- The cases you may see — `GET /cases` · Any signed-in staff member.
- List focus areas — `GET /focus-areas` · Any active staff member (paralegals too).

**Filters and search** (query parameters the list accepts)

- `status` — `open` / `on_hold` / `closed`  _(GET /cases)_
- `focus_area_id` — string (uuid)  _(GET /cases)_
- `urgent` — boolean. `true`: only urgent cases. `false`: only the others.  _(GET /cases)_
- `safety` — boolean. `true`: only cases with a safety concern. `false`: only the others.  _(GET /cases)_
- `assigned_to` — string (uuid) or `me`. A staff id, or `me`. Cases that person works on, as lead or in support.  _(GET /cases)_
- `no_lead` — boolean. `true`: only cases nobody leads yet. `false`: only cases that have a lead.  _(GET /cases)_
- `q` — string. Search in title, client name, client email and reference, any letter case.  _(GET /cases)_
- `sort` — `newest` / `oldest` / `priority` / `deadline`  _(GET /cases)_
- `active` — boolean. `true`: only active. `false`: only retired. Omit for all.  _(GET /focus-areas)_

**Paging:** server-paged (`page`, `limit`; the client follows `pagination` and never re-slices).

**Endpoints**

- `GET /cases` — The cases you may see: described in full [above](#op-get-cases).
- `GET /focus-areas` — List focus areas: described in full [above](#op-get-focus-areas).

### 11. `/cases/new` — New case

| | |
|---|---|
| Audience | **Staff**: signed in (`RequireAuth`) |
| Frame | Layout (sidebar + top bar) |
| Access | needs `create_cases + view_all_cases` |
| Sidebar | no |
| Status | **Built** (2026-12-17). Browser-checked against a stand-in server that serves the OpenAPI document's own examples and checks every request against it; not yet run against the live server. See `docs/screen-audit.md`. |
| Purpose | Open a case directly, for a walk-in client. |

**Shows**

- List focus areas — `GET /focus-areas` · Any active staff member (paralegals too).

**Filters and search** (query parameters the list accepts)

- `active` — boolean. `true`: only active. `false`: only retired. Omit for all.  _(GET /focus-areas)_

**Actions and forms**

- Open a case directly (a walk-in client) — `POST /cases` · Needs `create_cases`, and a way to see the case afterwards (`view_all_cases`, which supervisors have): the answer is the new case.

**Endpoints**


<a id="op-post-cases"></a>
#### `POST /cases` — Open a case directly (a walk-in client)

**Auth:** signed-in staff (`Authorization: Bearer`) · operationId `createCase`

> Needs `create_cases`, and a way to see the case afterwards (`view_all_cases`, which supervisors have): the answer is the new case. To make a case from a submission use `POST /submissions/{id}/convert` instead: it carries the submission's details over.
>
> A case needs an email **or** a phone number for the client (the phone with the country code), a focus area that is **in use** (one retired area is refused), and where the incident happened (`incident_country`, `incident_state`), which is kept apart from where the client lives. It starts `open` with nobody assigned; choose people with `PUT /cases/{id}/assignments`.
> The reference (`CS-2026-XXXXXX`), the creator and the starting state are set by the database, whatever you send.
>
> **Retry safely:** send an `Idempotency-Key` header. If the answer is lost, a retry with the same key returns the **original answer** (remembered for 24 hours) instead of doing the work twice.

**Parameters**

| Field | Type | Required | Notes |
|---|---|---|---|
| `Idempotency-Key` | string (header) |  | Makes the request safe to retry; see "Conventions" above. |

**Request body** (`application/json`, required)

| Field | Type | Required | Notes |
|---|---|---|---|
| `title` | string | yes | length 5–200 |
| `description` | string | yes | The facts. From a submission it is the client's own words, unedited. length 20–10000 |
| `focus_area_id` | string (uuid) | yes | One focus area, **in use** (a retired one is refused). It decides which paralegals see the case |
| `client_type` | string | yes | one of `individual`, `on_behalf_of_someone`, `community_or_group`, `organization` |
| `client_name` | string | yes | length 2–255 |
| `organization_name` | string or null |  | Required for a `community_or_group` or `organization` client. length 2–255 |
| `client_email` | string or null (email) |  | Stored lower-case. The client needs an email **or** a phone number |
| `client_phone` | string or null |  | A real phone number **with the country code**. Stored as E.164 |
| `preferred_contact_method` | string |  | one of `email`, `phone_call`, `sms`, `whatsapp`. default `"phone_call"` |
| `preferred_language` | string |  | A language code such as `en`, `fr`, `yo`. default `"en"`. pattern `^[A-Za-z]{2,3}(-[A-Za-z]{2,4})?$` |
| `safe_to_leave_message` | boolean |  | `false`: do not leave a message (other people may see the phone). default `false` |
| `client_country` | string | yes | Where the client lives. ISO 3166-1 alpha-2, any letter case, must be a real country. pattern `^[A-Za-z]{2}$` |
| `client_state` | string | yes | length 2–100 |
| `client_city` | string or null |  | length 2–100 |
| `incident_date` | string or null |  | `YYYY-MM-DD`, not in the future. pattern `^\d{4}-\d{2}-\d{2}$` |
| `incident_ongoing` | boolean |  | default `false` |
| `incident_country` | string | yes | **Where it happened**: decides the jurisdiction, and is often not where the client lives. pattern `^[A-Za-z]{2}$` |
| `incident_state` | string | yes | length 2–100 |
| `incident_city` | string or null |  | length 2–100 |
| `other_parties` | string or null |  | Names on the other side. length 0–2000 |
| `is_urgent` | boolean |  | default `false` |
| `urgency_reason` | string or null |  | length 0–1000 |
| `deadline_date` | string or null |  | `YYYY-MM-DD`. pattern `^\d{4}-\d{2}-\d{2}$` |
| `safety_concern` | boolean |  | default `false` |
| `safety_details` | string or null |  | Sensitive. length 0–2000 |
| `already_in_court` | boolean |  | default `false` |
| `prior_actions` | string or null |  | Police report, an earlier lawyer, the court and case number. length 0–2000 |
| `people_affected` | integer or null |  | 1…1000000 |
| `desired_outcome` | string or null |  | length 0–2000 |
| `↳ rule` |  |  | At least one of `client_email`, `client_phone` must be sent. |

**Response 201** — Opened.

| `data` field | Type | Required | Notes |
|---|---|---|---|
| `case` | object | yes |  |
| `case.id` | string (uuid) | yes |  |
| `case.reference` | string | yes |  |
| `case.status` | string | yes | one of `open`, `on_hold`, `closed` |
| `case.outcome` | string or null | yes | How it ended. Only a closed case has one. one of `resolved`, `settled`, `withdrawn`, `referred_out`, `not_pursued`, `other`, `null` |
| `case.title` | string | yes |  |
| `case.client_name` | string | yes |  |
| `case.organization_name` | string or null | yes | Filled for `community_or_group` and `organization` clients |
| `case.focus_area` | object | yes |  |
| `case.focus_area.id` | string (uuid) | yes |  |
| `case.focus_area.name` | string | yes |  |
| `case.focus_area.active` | boolean | yes | `false` = retired |
| `case.is_urgent` | boolean | yes | As a person judged it (a supervisor or paralegal sets this) |
| `case.safety_concern` | boolean | yes | There is a safety concern: treat these first |
| `case.deadline_date` | string or null | yes | `YYYY-MM-DD` |
| `case.lead` | object | yes | Who leads the case. `null` = nobody yet |
| `case.lead.id` | string (uuid) or null | yes |  |
| `case.lead.full_name` | string or null | yes |  |
| `case.assignees` | array of objects | yes | Everyone on the case, the lead first |
| `case.assignees[].id` | string (uuid) | yes |  |
| `case.assignees[].full_name` | string or null | yes |  |
| `case.assignees[].role` | string | yes | one of `lead`, `support` |
| `case.created_at` | string (date-time) | yes |  |
| `case.updated_at` | string (date-time) | yes |  |
| `case.closed_at` | string or null (date-time) | yes |  |
| `case.closing_notes` | string or null | yes | Written when the case was closed |
| `case.closed_by` | object | yes | Who closed it. `full_name` is `null` when you may not see staff profiles |
| `case.closed_by.id` | string (uuid) or null | yes |  |
| `case.closed_by.full_name` | string or null | yes |  |
| `case.description` | string | yes |  |
| `case.client_type` | string | yes | one of `individual`, `on_behalf_of_someone`, `community_or_group`, `organization` |
| `case.client_email` | string or null | yes |  |
| `case.client_phone` | string or null | yes | E.164 |
| `case.preferred_contact_method` | string | yes | one of `email`, `phone_call`, `sms`, `whatsapp` |
| `case.preferred_language` | string | yes |  |
| `case.safe_to_leave_message` | boolean | yes |  |
| `case.client_country` | string | yes | Where the client lives |
| `case.client_state` | string | yes |  |
| `case.client_city` | string or null | yes |  |
| `case.incident_date` | string or null | yes |  |
| `case.incident_ongoing` | boolean | yes |  |
| `case.incident_country` | string | yes | Where it happened (jurisdiction) |
| `case.incident_state` | string | yes |  |
| `case.incident_city` | string or null | yes |  |
| `case.other_parties` | string or null | yes |  |
| `case.urgency_reason` | string or null | yes |  |
| `case.safety_details` | string or null | yes | Sensitive |
| `case.already_in_court` | boolean | yes |  |
| `case.prior_actions` | string or null | yes |  |
| `case.people_affected` | integer or null | yes |  |
| `case.desired_outcome` | string or null | yes |  |
| `case.source_submission` | object | yes | The submission this case was made from. `reference` is `null` when you may not see submissions |
| `case.source_submission.id` | string (uuid) or null | yes |  |
| `case.source_submission.reference` | string or null | yes |  |
| `case.created_by` | object | yes | Who opened it |
| `case.created_by.id` | string (uuid) or null | yes |  |
| `case.created_by.full_name` | string or null | yes |  |
| `case.parties` | array of objects | yes | The other people in the matter (see `GET /cases/{id}/parties`) |
| `case.parties[].id` | string (uuid) | yes |  |
| `case.parties[].role` | string | yes | one of `opposing_party`, `witness`, `counsel`, `other` |
| `case.parties[].name` | string | yes |  |
| `case.parties[].organization` | string or null | yes |  |
| `case.parties[].email` | string or null | yes |  |
| `case.parties[].phone` | string or null | yes | E.164 |
| `case.parties[].notes` | string or null | yes |  |
| `case.parties[].created_by` | object | yes | Who added it |
| `case.parties[].created_by.id` | string (uuid) or null | yes |  |
| `case.parties[].created_by.full_name` | string or null | yes |  |
| `case.parties[].created_at` | string (date-time) | yes |  |
| `case.parties[].updated_at` | string (date-time) | yes |  |
| `case.events` | array of objects | yes | The history, oldest first |
| `case.events[].id` | integer | yes |  |
| `case.events[].created_at` | string (date-time) | yes |  |
| `case.events[].event` | string | yes | one of `created`, `status_changed`, `focus_area_changed`, `urgency_changed`, `assigned`, `unassigned`, `role_changed`, `party_added`, `party_removed`, `document_added`, `document_removed`, `task_added`, `task_status_changed`, `task_rescheduled`, `task_assigned` |
| `case.events[].from_value` | string or null | yes | The previous value: a stage, a focus area id, `"true"`/`"false"` for urgency, or a role |
| `case.events[].to_value` | string or null | yes | The new value |
| `case.events[].reason` | string or null | yes | The outcome when a case is closed, or the reason for a change of urgency |
| `case.events[].detail` | string or null | yes | What it was about: the name of a party that was added or removed (`from_value`/`to_value` hold their role). For `document_added` / `document_removed` it is the file name (the reason a document was hidden is in `reason`). For an `unassigned` entry it says `The staff member was removed` when that person's login was removed from the firm (then `profile` is `null`) |
| `case.events[].actor` | object | yes | Who did it. `null` = the server itself |
| `case.events[].actor.id` | string (uuid) or null | yes |  |
| `case.events[].actor.full_name` | string or null | yes |  |
| `case.events[].profile` | object | yes | The paralegal an assignment event is about (`assigned`, `unassigned`, `role_changed`) |
| `case.events[].profile.id` | string (uuid) or null | yes |  |
| `case.events[].profile.full_name` | string or null | yes |  |

**Errors**

- `400` — BadRequest (shared; see "Shared error responses")
- `401` — Unauthorized (shared; see "Shared error responses")
- `403` — PermissionDenied (shared; see "Shared error responses")
- `409` — IdempotencyInProgress (shared; see "Shared error responses")
- `422` — IdempotencyKeyReused (shared; see "Shared error responses")

- `GET /focus-areas` — List focus areas: described in full [above](#op-get-focus-areas).

#### The case page, `/cases/:caseId`, is a nested layout

One layout (`CaseLayout`: heading and a tab per section) with the sections below as child routes. Every section is open to "anyone who may see the case"; for anyone else the server answers `404`.

### 12. `/cases/:caseId` — Case: Overview

| | |
|---|---|
| Audience | **Staff**: signed in (`RequireAuth`) |
| Frame | Layout > CaseLayout (tabs) |
| Access | any signed-in staff member (the server decides which rows they see) |
| Sidebar | no |
| Status | **Built** (2026-12-17). Browser-checked against a stand-in server that serves the OpenAPI document's own examples and checks every request against it; not yet run against the live server. See `docs/screen-audit.md`. |
| Purpose | The case in full: the client, the incident, who is assigned. |

**Shows**

- One case, in full — `GET /cases/{id}` · Any signed-in staff member who may see the case (otherwise `404`: you cannot tell a hidden case from one that does not exist).

**Actions and forms**

- Change a case or its stage — `PATCH /cases/{id}` · Needs `edit_cases` **and** a case you may edit: every case if you have `view_all_cases`, otherwise only a case you are assigned to (anything else is `404`: the case is hidden from you or not yours to edit).
- Choose who works on a case — `PUT /cases/{id}/assignments` · Needs `assign_cases` and a case you can see.

**Endpoints**


<a id="op-get-cases-id"></a>
#### `GET /cases/{id}` — One case, in full

**Auth:** signed-in staff (`Authorization: Bearer`) · operationId `getCase`

> Any signed-in staff member who may see the case (otherwise `404`: you cannot tell a hidden case from one that does not exist). Includes who is assigned and the **history** of the case: opened, every change of stage, focus area or urgency, every assignment. It is written by the database itself, so it cannot be edited.
> In `events`, `lead`, `assignees`, `created_by` and `closed_by`, a person's `full_name` is `null` when you may not see staff profiles (you need `view_staff`; supervisors usually have it, paralegals do not): show the id or "a colleague". `events[].actor` is `null` when the server acted.
> This is personal data about people asking for legal help, some of it sensitive (`safety_details`, `prior_actions`): show it only to people who need it.

**Parameters**

| Field | Type | Required | Notes |
|---|---|---|---|
| `id` | string (uuid) (path) | yes | The id of the case |

**Response 200** — The case.

| `data` field | Type | Required | Notes |
|---|---|---|---|
| `case` | object | yes |  |
| `case.id` | string (uuid) | yes |  |
| `case.reference` | string | yes |  |
| `case.status` | string | yes | one of `open`, `on_hold`, `closed` |
| `case.outcome` | string or null | yes | How it ended. Only a closed case has one. one of `resolved`, `settled`, `withdrawn`, `referred_out`, `not_pursued`, `other`, `null` |
| `case.title` | string | yes |  |
| `case.client_name` | string | yes |  |
| `case.organization_name` | string or null | yes | Filled for `community_or_group` and `organization` clients |
| `case.focus_area` | object | yes |  |
| `case.focus_area.id` | string (uuid) | yes |  |
| `case.focus_area.name` | string | yes |  |
| `case.focus_area.active` | boolean | yes | `false` = retired |
| `case.is_urgent` | boolean | yes | As a person judged it (a supervisor or paralegal sets this) |
| `case.safety_concern` | boolean | yes | There is a safety concern: treat these first |
| `case.deadline_date` | string or null | yes | `YYYY-MM-DD` |
| `case.lead` | object | yes | Who leads the case. `null` = nobody yet |
| `case.lead.id` | string (uuid) or null | yes |  |
| `case.lead.full_name` | string or null | yes |  |
| `case.assignees` | array of objects | yes | Everyone on the case, the lead first |
| `case.assignees[].id` | string (uuid) | yes |  |
| `case.assignees[].full_name` | string or null | yes |  |
| `case.assignees[].role` | string | yes | one of `lead`, `support` |
| `case.created_at` | string (date-time) | yes |  |
| `case.updated_at` | string (date-time) | yes |  |
| `case.closed_at` | string or null (date-time) | yes |  |
| `case.closing_notes` | string or null | yes | Written when the case was closed |
| `case.closed_by` | object | yes | Who closed it. `full_name` is `null` when you may not see staff profiles |
| `case.closed_by.id` | string (uuid) or null | yes |  |
| `case.closed_by.full_name` | string or null | yes |  |
| `case.description` | string | yes |  |
| `case.client_type` | string | yes | one of `individual`, `on_behalf_of_someone`, `community_or_group`, `organization` |
| `case.client_email` | string or null | yes |  |
| `case.client_phone` | string or null | yes | E.164 |
| `case.preferred_contact_method` | string | yes | one of `email`, `phone_call`, `sms`, `whatsapp` |
| `case.preferred_language` | string | yes |  |
| `case.safe_to_leave_message` | boolean | yes |  |
| `case.client_country` | string | yes | Where the client lives |
| `case.client_state` | string | yes |  |
| `case.client_city` | string or null | yes |  |
| `case.incident_date` | string or null | yes |  |
| `case.incident_ongoing` | boolean | yes |  |
| `case.incident_country` | string | yes | Where it happened (jurisdiction) |
| `case.incident_state` | string | yes |  |
| `case.incident_city` | string or null | yes |  |
| `case.other_parties` | string or null | yes |  |
| `case.urgency_reason` | string or null | yes |  |
| `case.safety_details` | string or null | yes | Sensitive |
| `case.already_in_court` | boolean | yes |  |
| `case.prior_actions` | string or null | yes |  |
| `case.people_affected` | integer or null | yes |  |
| `case.desired_outcome` | string or null | yes |  |
| `case.source_submission` | object | yes | The submission this case was made from. `reference` is `null` when you may not see submissions |
| `case.source_submission.id` | string (uuid) or null | yes |  |
| `case.source_submission.reference` | string or null | yes |  |
| `case.created_by` | object | yes | Who opened it |
| `case.created_by.id` | string (uuid) or null | yes |  |
| `case.created_by.full_name` | string or null | yes |  |
| `case.parties` | array of objects | yes | The other people in the matter (see `GET /cases/{id}/parties`) |
| `case.parties[].id` | string (uuid) | yes |  |
| `case.parties[].role` | string | yes | one of `opposing_party`, `witness`, `counsel`, `other` |
| `case.parties[].name` | string | yes |  |
| `case.parties[].organization` | string or null | yes |  |
| `case.parties[].email` | string or null | yes |  |
| `case.parties[].phone` | string or null | yes | E.164 |
| `case.parties[].notes` | string or null | yes |  |
| `case.parties[].created_by` | object | yes | Who added it |
| `case.parties[].created_by.id` | string (uuid) or null | yes |  |
| `case.parties[].created_by.full_name` | string or null | yes |  |
| `case.parties[].created_at` | string (date-time) | yes |  |
| `case.parties[].updated_at` | string (date-time) | yes |  |
| `case.events` | array of objects | yes | The history, oldest first |
| `case.events[].id` | integer | yes |  |
| `case.events[].created_at` | string (date-time) | yes |  |
| `case.events[].event` | string | yes | one of `created`, `status_changed`, `focus_area_changed`, `urgency_changed`, `assigned`, `unassigned`, `role_changed`, `party_added`, `party_removed`, `document_added`, `document_removed`, `task_added`, `task_status_changed`, `task_rescheduled`, `task_assigned` |
| `case.events[].from_value` | string or null | yes | The previous value: a stage, a focus area id, `"true"`/`"false"` for urgency, or a role |
| `case.events[].to_value` | string or null | yes | The new value |
| `case.events[].reason` | string or null | yes | The outcome when a case is closed, or the reason for a change of urgency |
| `case.events[].detail` | string or null | yes | What it was about: the name of a party that was added or removed (`from_value`/`to_value` hold their role). For `document_added` / `document_removed` it is the file name (the reason a document was hidden is in `reason`). For an `unassigned` entry it says `The staff member was removed` when that person's login was removed from the firm (then `profile` is `null`) |
| `case.events[].actor` | object | yes | Who did it. `null` = the server itself |
| `case.events[].actor.id` | string (uuid) or null | yes |  |
| `case.events[].actor.full_name` | string or null | yes |  |
| `case.events[].profile` | object | yes | The paralegal an assignment event is about (`assigned`, `unassigned`, `role_changed`) |
| `case.events[].profile.id` | string (uuid) or null | yes |  |
| `case.events[].profile.full_name` | string or null | yes |  |

**Errors**

- `400` — BadRequest (shared; see "Shared error responses")
- `401` — Unauthorized (shared; see "Shared error responses")
- `403` — PermissionDenied (shared; see "Shared error responses")
- `404` — NotFound (shared; see "Shared error responses")


<a id="op-patch-cases-id"></a>
#### `PATCH /cases/{id}` — Change a case or its stage

**Auth:** signed-in staff (`Authorization: Bearer`) · operationId `updateCase`

> Needs `edit_cases` **and** a case you may edit: every case if you have `view_all_cases`, otherwise only a case you are assigned to (anything else is `404`: the case is hidden from you or not yours to edit). Supervisors have both by default; paralegals have neither until a supervisor grants them `edit_cases`.
> Send at least one field. `null` or an empty string clears an optional text (the client's email or phone cannot both be cleared: `400`). Everything else in the body is ignored. A case can be moved to another focus area, but only one that is in use.
>
> **Stages**: `open` and `on_hold` can each go to the other, and either can be `closed`; a `closed` case can only be reopened (`open`). **Closing needs an `outcome`** in the same request (`400` without it); reopening clears it. Any other move is `409` with the reason. Who closed it and when are recorded by the database, whatever you send.
> A change of stage, focus area or urgency is added to the history; other edits are not.

**Parameters**

| Field | Type | Required | Notes |
|---|---|---|---|
| `id` | string (uuid) (path) | yes | The id of the case |

**Request body** (`application/json`, required)

| Field | Type | Required | Notes |
|---|---|---|---|
| `title` | string |  | length 5–200 |
| `description` | string |  | The facts. From a submission it is the client's own words, unedited. length 20–10000 |
| `focus_area_id` | string (uuid) |  | One focus area, **in use** (a retired one is refused). It decides which paralegals see the case |
| `client_type` | string |  | one of `individual`, `on_behalf_of_someone`, `community_or_group`, `organization` |
| `client_name` | string |  | length 2–255 |
| `organization_name` | string or null |  | Required for a `community_or_group` or `organization` client. length 2–255 |
| `client_email` | string or null (email) |  | Stored lower-case. The client needs an email **or** a phone number |
| `client_phone` | string or null |  | A real phone number **with the country code**. Stored as E.164 |
| `preferred_contact_method` | string |  | one of `email`, `phone_call`, `sms`, `whatsapp` |
| `preferred_language` | string |  | A language code such as `en`, `fr`, `yo`. pattern `^[A-Za-z]{2,3}(-[A-Za-z]{2,4})?$` |
| `safe_to_leave_message` | boolean |  | `false`: do not leave a message (other people may see the phone) |
| `client_country` | string |  | Where the client lives. ISO 3166-1 alpha-2, any letter case, must be a real country. pattern `^[A-Za-z]{2}$` |
| `client_state` | string |  | length 2–100 |
| `client_city` | string or null |  | length 2–100 |
| `incident_date` | string or null |  | `YYYY-MM-DD`, not in the future. pattern `^\d{4}-\d{2}-\d{2}$` |
| `incident_ongoing` | boolean |  |  |
| `incident_country` | string |  | **Where it happened**: decides the jurisdiction, and is often not where the client lives. pattern `^[A-Za-z]{2}$` |
| `incident_state` | string |  | length 2–100 |
| `incident_city` | string or null |  | length 2–100 |
| `other_parties` | string or null |  | Names on the other side. length 0–2000 |
| `is_urgent` | boolean |  |  |
| `urgency_reason` | string or null |  | length 0–1000 |
| `deadline_date` | string or null |  | `YYYY-MM-DD`. pattern `^\d{4}-\d{2}-\d{2}$` |
| `safety_concern` | boolean |  |  |
| `safety_details` | string or null |  | Sensitive. length 0–2000 |
| `already_in_court` | boolean |  |  |
| `prior_actions` | string or null |  | Police report, an earlier lawyer, the court and case number. length 0–2000 |
| `people_affected` | integer or null |  | 1…1000000 |
| `desired_outcome` | string or null |  | length 0–2000 |
| `status` | string |  | one of `open`, `on_hold`, `closed` |
| `outcome` | string |  | Required when `status` is `closed`. Reopening clears it. one of `resolved`, `settled`, `withdrawn`, `referred_out`, `not_pursued`, `other` |
| `closing_notes` | string or null |  | How it ended. `null` or an empty string clears it. length 0–5000 |

**Response 200** — Updated. The whole case again.

| `data` field | Type | Required | Notes |
|---|---|---|---|
| `case` | object | yes |  |
| `case.id` | string (uuid) | yes |  |
| `case.reference` | string | yes |  |
| `case.status` | string | yes | one of `open`, `on_hold`, `closed` |
| `case.outcome` | string or null | yes | How it ended. Only a closed case has one. one of `resolved`, `settled`, `withdrawn`, `referred_out`, `not_pursued`, `other`, `null` |
| `case.title` | string | yes |  |
| `case.client_name` | string | yes |  |
| `case.organization_name` | string or null | yes | Filled for `community_or_group` and `organization` clients |
| `case.focus_area` | object | yes |  |
| `case.focus_area.id` | string (uuid) | yes |  |
| `case.focus_area.name` | string | yes |  |
| `case.focus_area.active` | boolean | yes | `false` = retired |
| `case.is_urgent` | boolean | yes | As a person judged it (a supervisor or paralegal sets this) |
| `case.safety_concern` | boolean | yes | There is a safety concern: treat these first |
| `case.deadline_date` | string or null | yes | `YYYY-MM-DD` |
| `case.lead` | object | yes | Who leads the case. `null` = nobody yet |
| `case.lead.id` | string (uuid) or null | yes |  |
| `case.lead.full_name` | string or null | yes |  |
| `case.assignees` | array of objects | yes | Everyone on the case, the lead first |
| `case.assignees[].id` | string (uuid) | yes |  |
| `case.assignees[].full_name` | string or null | yes |  |
| `case.assignees[].role` | string | yes | one of `lead`, `support` |
| `case.created_at` | string (date-time) | yes |  |
| `case.updated_at` | string (date-time) | yes |  |
| `case.closed_at` | string or null (date-time) | yes |  |
| `case.closing_notes` | string or null | yes | Written when the case was closed |
| `case.closed_by` | object | yes | Who closed it. `full_name` is `null` when you may not see staff profiles |
| `case.closed_by.id` | string (uuid) or null | yes |  |
| `case.closed_by.full_name` | string or null | yes |  |
| `case.description` | string | yes |  |
| `case.client_type` | string | yes | one of `individual`, `on_behalf_of_someone`, `community_or_group`, `organization` |
| `case.client_email` | string or null | yes |  |
| `case.client_phone` | string or null | yes | E.164 |
| `case.preferred_contact_method` | string | yes | one of `email`, `phone_call`, `sms`, `whatsapp` |
| `case.preferred_language` | string | yes |  |
| `case.safe_to_leave_message` | boolean | yes |  |
| `case.client_country` | string | yes | Where the client lives |
| `case.client_state` | string | yes |  |
| `case.client_city` | string or null | yes |  |
| `case.incident_date` | string or null | yes |  |
| `case.incident_ongoing` | boolean | yes |  |
| `case.incident_country` | string | yes | Where it happened (jurisdiction) |
| `case.incident_state` | string | yes |  |
| `case.incident_city` | string or null | yes |  |
| `case.other_parties` | string or null | yes |  |
| `case.urgency_reason` | string or null | yes |  |
| `case.safety_details` | string or null | yes | Sensitive |
| `case.already_in_court` | boolean | yes |  |
| `case.prior_actions` | string or null | yes |  |
| `case.people_affected` | integer or null | yes |  |
| `case.desired_outcome` | string or null | yes |  |
| `case.source_submission` | object | yes | The submission this case was made from. `reference` is `null` when you may not see submissions |
| `case.source_submission.id` | string (uuid) or null | yes |  |
| `case.source_submission.reference` | string or null | yes |  |
| `case.created_by` | object | yes | Who opened it |
| `case.created_by.id` | string (uuid) or null | yes |  |
| `case.created_by.full_name` | string or null | yes |  |
| `case.parties` | array of objects | yes | The other people in the matter (see `GET /cases/{id}/parties`) |
| `case.parties[].id` | string (uuid) | yes |  |
| `case.parties[].role` | string | yes | one of `opposing_party`, `witness`, `counsel`, `other` |
| `case.parties[].name` | string | yes |  |
| `case.parties[].organization` | string or null | yes |  |
| `case.parties[].email` | string or null | yes |  |
| `case.parties[].phone` | string or null | yes | E.164 |
| `case.parties[].notes` | string or null | yes |  |
| `case.parties[].created_by` | object | yes | Who added it |
| `case.parties[].created_by.id` | string (uuid) or null | yes |  |
| `case.parties[].created_by.full_name` | string or null | yes |  |
| `case.parties[].created_at` | string (date-time) | yes |  |
| `case.parties[].updated_at` | string (date-time) | yes |  |
| `case.events` | array of objects | yes | The history, oldest first |
| `case.events[].id` | integer | yes |  |
| `case.events[].created_at` | string (date-time) | yes |  |
| `case.events[].event` | string | yes | one of `created`, `status_changed`, `focus_area_changed`, `urgency_changed`, `assigned`, `unassigned`, `role_changed`, `party_added`, `party_removed`, `document_added`, `document_removed`, `task_added`, `task_status_changed`, `task_rescheduled`, `task_assigned` |
| `case.events[].from_value` | string or null | yes | The previous value: a stage, a focus area id, `"true"`/`"false"` for urgency, or a role |
| `case.events[].to_value` | string or null | yes | The new value |
| `case.events[].reason` | string or null | yes | The outcome when a case is closed, or the reason for a change of urgency |
| `case.events[].detail` | string or null | yes | What it was about: the name of a party that was added or removed (`from_value`/`to_value` hold their role). For `document_added` / `document_removed` it is the file name (the reason a document was hidden is in `reason`). For an `unassigned` entry it says `The staff member was removed` when that person's login was removed from the firm (then `profile` is `null`) |
| `case.events[].actor` | object | yes | Who did it. `null` = the server itself |
| `case.events[].actor.id` | string (uuid) or null | yes |  |
| `case.events[].actor.full_name` | string or null | yes |  |
| `case.events[].profile` | object | yes | The paralegal an assignment event is about (`assigned`, `unassigned`, `role_changed`) |
| `case.events[].profile.id` | string (uuid) or null | yes |  |
| `case.events[].profile.full_name` | string or null | yes |  |

**Errors**

- `400` — BadRequest (shared; see "Shared error responses")
- `401` — Unauthorized (shared; see "Shared error responses")
- `403` — PermissionDenied (shared; see "Shared error responses")
- `404` — NotFound (shared; see "Shared error responses")
- `409` — That change is not allowed from the current stage (`CONFLICT`), with the database's own explanation.


<a id="op-put-cases-id-assignments"></a>
#### `PUT /cases/{id}/assignments` — Choose who works on a case

**Auth:** signed-in staff (`Authorization: Bearer`) · operationId `assignCase`

> Needs `assign_cases` and a case you can see. Replaces the whole set in one go: an optional **lead** (`lead_id`, or `null` for none) and up to 10 **supporting paralegals** (`support_ids`, `[]` for none). Both keys are required, so an empty body can never clear a case by accident. Whoever is not listed is taken off the case; a lead who becomes a supporter just changes role; listing the lead among the supporters is harmless.
> Only **active paralegals** can be assigned (`400` otherwise). Anyone assigned always sees the case, whatever their focus areas, and the paralegals you remove stop seeing it (unless their focus area covers it).
> Every change is added to the history, and `lead` on the case follows it.

**Parameters**

| Field | Type | Required | Notes |
|---|---|---|---|
| `id` | string (uuid) (path) | yes | The id of the case |

**Request body** (`application/json`, required)

| Field | Type | Required | Notes |
|---|---|---|---|
| `lead_id` | string or null (uuid) | yes | The lead paralegal, or `null` for no lead |
| `support_ids` | array of string (uuid) | yes | Supporting paralegals. `[]` for none. 0–10 items |

**Response 200** — Assigned. The whole case again.

| `data` field | Type | Required | Notes |
|---|---|---|---|
| `case` | object | yes |  |
| `case.id` | string (uuid) | yes |  |
| `case.reference` | string | yes |  |
| `case.status` | string | yes | one of `open`, `on_hold`, `closed` |
| `case.outcome` | string or null | yes | How it ended. Only a closed case has one. one of `resolved`, `settled`, `withdrawn`, `referred_out`, `not_pursued`, `other`, `null` |
| `case.title` | string | yes |  |
| `case.client_name` | string | yes |  |
| `case.organization_name` | string or null | yes | Filled for `community_or_group` and `organization` clients |
| `case.focus_area` | object | yes |  |
| `case.focus_area.id` | string (uuid) | yes |  |
| `case.focus_area.name` | string | yes |  |
| `case.focus_area.active` | boolean | yes | `false` = retired |
| `case.is_urgent` | boolean | yes | As a person judged it (a supervisor or paralegal sets this) |
| `case.safety_concern` | boolean | yes | There is a safety concern: treat these first |
| `case.deadline_date` | string or null | yes | `YYYY-MM-DD` |
| `case.lead` | object | yes | Who leads the case. `null` = nobody yet |
| `case.lead.id` | string (uuid) or null | yes |  |
| `case.lead.full_name` | string or null | yes |  |
| `case.assignees` | array of objects | yes | Everyone on the case, the lead first |
| `case.assignees[].id` | string (uuid) | yes |  |
| `case.assignees[].full_name` | string or null | yes |  |
| `case.assignees[].role` | string | yes | one of `lead`, `support` |
| `case.created_at` | string (date-time) | yes |  |
| `case.updated_at` | string (date-time) | yes |  |
| `case.closed_at` | string or null (date-time) | yes |  |
| `case.closing_notes` | string or null | yes | Written when the case was closed |
| `case.closed_by` | object | yes | Who closed it. `full_name` is `null` when you may not see staff profiles |
| `case.closed_by.id` | string (uuid) or null | yes |  |
| `case.closed_by.full_name` | string or null | yes |  |
| `case.description` | string | yes |  |
| `case.client_type` | string | yes | one of `individual`, `on_behalf_of_someone`, `community_or_group`, `organization` |
| `case.client_email` | string or null | yes |  |
| `case.client_phone` | string or null | yes | E.164 |
| `case.preferred_contact_method` | string | yes | one of `email`, `phone_call`, `sms`, `whatsapp` |
| `case.preferred_language` | string | yes |  |
| `case.safe_to_leave_message` | boolean | yes |  |
| `case.client_country` | string | yes | Where the client lives |
| `case.client_state` | string | yes |  |
| `case.client_city` | string or null | yes |  |
| `case.incident_date` | string or null | yes |  |
| `case.incident_ongoing` | boolean | yes |  |
| `case.incident_country` | string | yes | Where it happened (jurisdiction) |
| `case.incident_state` | string | yes |  |
| `case.incident_city` | string or null | yes |  |
| `case.other_parties` | string or null | yes |  |
| `case.urgency_reason` | string or null | yes |  |
| `case.safety_details` | string or null | yes | Sensitive |
| `case.already_in_court` | boolean | yes |  |
| `case.prior_actions` | string or null | yes |  |
| `case.people_affected` | integer or null | yes |  |
| `case.desired_outcome` | string or null | yes |  |
| `case.source_submission` | object | yes | The submission this case was made from. `reference` is `null` when you may not see submissions |
| `case.source_submission.id` | string (uuid) or null | yes |  |
| `case.source_submission.reference` | string or null | yes |  |
| `case.created_by` | object | yes | Who opened it |
| `case.created_by.id` | string (uuid) or null | yes |  |
| `case.created_by.full_name` | string or null | yes |  |
| `case.parties` | array of objects | yes | The other people in the matter (see `GET /cases/{id}/parties`) |
| `case.parties[].id` | string (uuid) | yes |  |
| `case.parties[].role` | string | yes | one of `opposing_party`, `witness`, `counsel`, `other` |
| `case.parties[].name` | string | yes |  |
| `case.parties[].organization` | string or null | yes |  |
| `case.parties[].email` | string or null | yes |  |
| `case.parties[].phone` | string or null | yes | E.164 |
| `case.parties[].notes` | string or null | yes |  |
| `case.parties[].created_by` | object | yes | Who added it |
| `case.parties[].created_by.id` | string (uuid) or null | yes |  |
| `case.parties[].created_by.full_name` | string or null | yes |  |
| `case.parties[].created_at` | string (date-time) | yes |  |
| `case.parties[].updated_at` | string (date-time) | yes |  |
| `case.events` | array of objects | yes | The history, oldest first |
| `case.events[].id` | integer | yes |  |
| `case.events[].created_at` | string (date-time) | yes |  |
| `case.events[].event` | string | yes | one of `created`, `status_changed`, `focus_area_changed`, `urgency_changed`, `assigned`, `unassigned`, `role_changed`, `party_added`, `party_removed`, `document_added`, `document_removed`, `task_added`, `task_status_changed`, `task_rescheduled`, `task_assigned` |
| `case.events[].from_value` | string or null | yes | The previous value: a stage, a focus area id, `"true"`/`"false"` for urgency, or a role |
| `case.events[].to_value` | string or null | yes | The new value |
| `case.events[].reason` | string or null | yes | The outcome when a case is closed, or the reason for a change of urgency |
| `case.events[].detail` | string or null | yes | What it was about: the name of a party that was added or removed (`from_value`/`to_value` hold their role). For `document_added` / `document_removed` it is the file name (the reason a document was hidden is in `reason`). For an `unassigned` entry it says `The staff member was removed` when that person's login was removed from the firm (then `profile` is `null`) |
| `case.events[].actor` | object | yes | Who did it. `null` = the server itself |
| `case.events[].actor.id` | string (uuid) or null | yes |  |
| `case.events[].actor.full_name` | string or null | yes |  |
| `case.events[].profile` | object | yes | The paralegal an assignment event is about (`assigned`, `unassigned`, `role_changed`) |
| `case.events[].profile.id` | string (uuid) or null | yes |  |
| `case.events[].profile.full_name` | string or null | yes |  |

**Errors**

- `400` — BadRequest (shared; see "Shared error responses")
- `401` — Unauthorized (shared; see "Shared error responses")
- `403` — PermissionDenied (shared; see "Shared error responses")
- `404` — NotFound (shared; see "Shared error responses")


### 13. `/cases/:caseId/timeline` — Case: Timeline

| | |
|---|---|
| Audience | **Staff**: signed in (`RequireAuth`) |
| Frame | Layout > CaseLayout (tabs) |
| Access | any signed-in staff member (the server decides which rows they see) |
| Sidebar | no |
| Status | **Built** (2026-12-17). Browser-checked against a stand-in server that serves the OpenAPI document's own examples and checks every request against it; not yet run against the live server. See `docs/screen-audit.md`. |
| Purpose | Notes and everything that happened, newest first. |

**Shows**

- The timeline: notes and everything that happened — `GET /cases/{id}/timeline` · Anyone who may see the case (otherwise `404`).

**Paging:** server-paged (`page`, `limit`; the client follows `pagination` and never re-slices).

**Endpoints**


<a id="op-get-cases-id-timeline"></a>
#### `GET /cases/{id}/timeline` — The timeline: notes and everything that happened

**Auth:** signed-in staff (`Authorization: Bearer`) · operationId `getCaseTimeline`

> Anyone who may see the case (otherwise `404`). The **notes** and the **history** (stage changes, urgency, focus area, assignments, parties) merged, newest first. Notes are placed at when they **happened** (`occurred_at`), history entries at when they were recorded. Each item is `{ type: "note", at, note }` or `{ type: "event", at, event }`.
> It merges the latest 500 of each, so one very long case cannot make a slow answer; `truncated: true` says older entries exist (the notes list and the case's own history have them all).

**Parameters**

| Field | Type | Required | Notes |
|---|---|---|---|
| `id` | string (uuid) (path) | yes | The id of the case |
| `page` | integer (query) |  | 1…∞. default `1` |
| `limit` | integer (query) |  | 1…100. default `30` |

**Response 200** — One page of the timeline.

| `data` field | Type | Required | Notes |
|---|---|---|---|
| `items` | array of object | yes |  |
| `items[] — variant type = "note"` | object |  | one of several shapes; the fields below apply to this one |
| `items[].type` | `"note"` | yes |  |
| `items[].at` | string (date-time) | yes |  |
| `items[].note` | object | yes |  |
| `items[].note.id` | string (uuid) | yes |  |
| `items[].note.kind` | string | yes | one of `note`, `client_contact`, `court`, `research`, `other` |
| `items[].note.body` | string | yes |  |
| `items[].note.occurred_at` | string (date-time) | yes | When it happened |
| `items[].note.created_at` | string (date-time) | yes | When it was written (set by the database) |
| `items[].note.author` | object | yes | Who wrote it. `full_name` is `null` when you may not see staff profiles |
| `items[].note.author.id` | string (uuid) or null | yes |  |
| `items[].note.author.full_name` | string or null | yes |  |
| `items[] — variant type = "event"` | object |  | one of several shapes; the fields below apply to this one |
| `items[].type` | `"event"` | yes |  |
| `items[].at` | string (date-time) | yes |  |
| `items[].event` | object | yes |  |
| `items[].event.id` | integer | yes |  |
| `items[].event.created_at` | string (date-time) | yes |  |
| `items[].event.event` | string | yes | one of `created`, `status_changed`, `focus_area_changed`, `urgency_changed`, `assigned`, `unassigned`, `role_changed`, `party_added`, `party_removed`, `document_added`, `document_removed`, `task_added`, `task_status_changed`, `task_rescheduled`, `task_assigned` |
| `items[].event.from_value` | string or null | yes | The previous value: a stage, a focus area id, `"true"`/`"false"` for urgency, or a role |
| `items[].event.to_value` | string or null | yes | The new value |
| `items[].event.reason` | string or null | yes | The outcome when a case is closed, or the reason for a change of urgency |
| `items[].event.detail` | string or null | yes | What it was about: the name of a party that was added or removed (`from_value`/`to_value` hold their role). For `document_added` / `document_removed` it is the file name (the reason a document was hidden is in `reason`). For an `unassigned` entry it says `The staff member was removed` when that person's login was removed from the firm (then `profile` is `null`) |
| `items[].event.actor` | object | yes | Who did it. `null` = the server itself |
| `items[].event.actor.id` | string (uuid) or null | yes |  |
| `items[].event.actor.full_name` | string or null | yes |  |
| `items[].event.profile` | object | yes | The paralegal an assignment event is about (`assigned`, `unassigned`, `role_changed`) |
| `items[].event.profile.id` | string (uuid) or null | yes |  |
| `items[].event.profile.full_name` | string or null | yes |  |
| `truncated` | boolean | yes | `true` when older entries exist than the ones merged |
| `pagination` | object | yes |  |
| `pagination.page` | integer | yes |  |
| `pagination.limit` | integer | yes |  |
| `pagination.total` | integer | yes | Everything that matches, across all pages |
| `pagination.total_pages` | integer | yes |  |

**Errors**

- `400` — BadRequest (shared; see "Shared error responses")
- `401` — Unauthorized (shared; see "Shared error responses")
- `403` — PermissionDenied (shared; see "Shared error responses")
- `404` — NotFound (shared; see "Shared error responses")


### 14. `/cases/:caseId/notes` — Case: Notes

| | |
|---|---|
| Audience | **Staff**: signed in (`RequireAuth`) |
| Frame | Layout > CaseLayout (tabs) |
| Access | any signed-in staff member (the server decides which rows they see) |
| Sidebar | no |
| Status | **Built** (2026-12-17). Browser-checked against a stand-in server that serves the OpenAPI document's own examples and checks every request against it; not yet run against the live server. See `docs/screen-audit.md`. |
| Purpose | The notes of the case. |

**Shows**

- The notes of a case — `GET /cases/{id}/notes` · Anyone who may see the case (otherwise `404`).

**Filters and search** (query parameters the list accepts)

- `kind` — `note` / `client_contact` / `court` / `research` / `other`  _(GET /cases/{id}/notes)_

**Paging:** server-paged (`page`, `limit`; the client follows `pagination` and never re-slices).

**Actions and forms**

- Add a note — `POST /cases/{id}/notes` · Allowed for only a paralegal **assigned to the case**, or a supervisor with `edit_cases` **and** `view_all_cases` (anyone else who can see the case gets `403`; a case you cannot see is `404`).

**Endpoints**


<a id="op-get-cases-id-notes"></a>
#### `GET /cases/{id}/notes` — The notes of a case

**Auth:** signed-in staff (`Authorization: Bearer`) · operationId `listCaseNotes`

> Anyone who may see the case (otherwise `404`). Newest first by when it **happened** (`occurred_at`). A page past the end is `200` with an empty list. `author.full_name` is `null` when you may not see staff profiles (you need `view_staff`).

**Parameters**

| Field | Type | Required | Notes |
|---|---|---|---|
| `id` | string (uuid) (path) | yes | The id of the case |
| `kind` | string (query) |  | one of `note`, `client_contact`, `court`, `research`, `other` |
| `page` | integer (query) |  | 1…∞. default `1` |
| `limit` | integer (query) |  | 1…100. default `20` |

**Response 200** — One page of notes.

| `data` field | Type | Required | Notes |
|---|---|---|---|
| `notes` | array of objects | yes |  |
| `notes[].id` | string (uuid) | yes |  |
| `notes[].kind` | string | yes | one of `note`, `client_contact`, `court`, `research`, `other` |
| `notes[].body` | string | yes |  |
| `notes[].occurred_at` | string (date-time) | yes | When it happened |
| `notes[].created_at` | string (date-time) | yes | When it was written (set by the database) |
| `notes[].author` | object | yes | Who wrote it. `full_name` is `null` when you may not see staff profiles |
| `notes[].author.id` | string (uuid) or null | yes |  |
| `notes[].author.full_name` | string or null | yes |  |
| `pagination` | object | yes |  |
| `pagination.page` | integer | yes |  |
| `pagination.limit` | integer | yes |  |
| `pagination.total` | integer | yes | Everything that matches, across all pages |
| `pagination.total_pages` | integer | yes |  |

**Errors**

- `400` — BadRequest (shared; see "Shared error responses")
- `401` — Unauthorized (shared; see "Shared error responses")
- `403` — PermissionDenied (shared; see "Shared error responses")
- `404` — NotFound (shared; see "Shared error responses")


<a id="op-post-cases-id-notes"></a>
#### `POST /cases/{id}/notes` — Add a note

**Auth:** signed-in staff (`Authorization: Bearer`) · operationId `addCaseNote`

> Allowed for only a paralegal **assigned to the case**, or a supervisor with `edit_cases` **and** `view_all_cases` (anyone else who can see the case gets `403`; a case you cannot see is `404`). Anyone assigned can write notes, even without `edit_cases`.
>
> **A note can never be edited or deleted**, by anyone, not even the Director: it is the legal record of what was done. Fix a mistake by adding a correcting note.
> `kind` is what it is about: `note` (default), `client_contact` (a call or meeting), `court`, `research` or `other`. `occurred_at` is when it **happened** (a call yesterday, a hearing last week); it defaults to now and cannot be more than a day ahead. The author and the time of writing are set by the database.
>
> **Retry safely:** send an `Idempotency-Key` header. If the answer is lost, a retry with the same key returns the **original answer** (remembered for 24 hours) instead of doing the work twice.

**Parameters**

| Field | Type | Required | Notes |
|---|---|---|---|
| `id` | string (uuid) (path) | yes | The id of the case |
| `Idempotency-Key` | string (header) |  | Makes the request safe to retry; see "Conventions" above. |

**Request body** (`application/json`, required)

| Field | Type | Required | Notes |
|---|---|---|---|
| `kind` | string |  | one of `note`, `client_contact`, `court`, `research`, `other`. default `"note"` |
| `body` | string | yes | length 1–10000 |
| `occurred_at` | string (date-time) |  | When it happened. Defaults to now; at most a day ahead |

**Response 201** — Added.

| `data` field | Type | Required | Notes |
|---|---|---|---|
| `note` | object | yes |  |
| `note.id` | string (uuid) | yes |  |
| `note.kind` | string | yes | one of `note`, `client_contact`, `court`, `research`, `other` |
| `note.body` | string | yes |  |
| `note.occurred_at` | string (date-time) | yes | When it happened |
| `note.created_at` | string (date-time) | yes | When it was written (set by the database) |
| `note.author` | object | yes | Who wrote it. `full_name` is `null` when you may not see staff profiles |
| `note.author.id` | string (uuid) or null | yes |  |
| `note.author.full_name` | string or null | yes |  |

**Errors**

- `400` — BadRequest (shared; see "Shared error responses")
- `401` — Unauthorized (shared; see "Shared error responses")
- `403` — PermissionDenied (shared; see "Shared error responses")
- `404` — NotFound (shared; see "Shared error responses")
- `409` — IdempotencyInProgress (shared; see "Shared error responses")
- `422` — IdempotencyKeyReused (shared; see "Shared error responses")


### 15. `/cases/:caseId/parties` — Case: Parties

| | |
|---|---|
| Audience | **Staff**: signed in (`RequireAuth`) |
| Frame | Layout > CaseLayout (tabs) |
| Access | any signed-in staff member (the server decides which rows they see) |
| Sidebar | no |
| Status | **Built** (2026-12-17). Browser-checked against a stand-in server that serves the OpenAPI document's own examples and checks every request against it; not yet run against the live server. See `docs/screen-audit.md`. |
| Purpose | The other people in the matter: the opposing party, witnesses and counsel. |

**Shows**

- The other people in the matter — `GET /cases/{id}/parties` · Anyone who may see the case (otherwise `404`).

**Actions and forms**

- Add a party — `POST /cases/{id}/parties` · Allowed for only a paralegal **assigned to the case**, or a supervisor with `edit_cases` **and** `view_all_cases`.
- Change a party — `PATCH /cases/{id}/parties/{partyId}` · Allowed for only a paralegal **assigned to the case**, or a supervisor with `edit_cases` **and** `view_all_cases`.
- Remove a party — `DELETE /cases/{id}/parties/{partyId}` · Allowed for only a paralegal **assigned to the case**, or a supervisor with `edit_cases` **and** `view_all_cases`.

**Endpoints**


<a id="op-get-cases-id-parties"></a>
#### `GET /cases/{id}/parties` — The other people in the matter

**Auth:** signed-in staff (`Authorization: Bearer`) · operationId `listCaseParties`

> Anyone who may see the case (otherwise `404`). The opposing party, witnesses and counsel, oldest first. (The client is on the case itself.) The same list is in the case's own detail as `parties`.

**Parameters**

| Field | Type | Required | Notes |
|---|---|---|---|
| `id` | string (uuid) (path) | yes | The id of the case |

**Response 200** — The parties.

| `data` field | Type | Required | Notes |
|---|---|---|---|
| `parties` | array of objects | yes |  |
| `parties[].id` | string (uuid) | yes |  |
| `parties[].role` | string | yes | one of `opposing_party`, `witness`, `counsel`, `other` |
| `parties[].name` | string | yes |  |
| `parties[].organization` | string or null | yes |  |
| `parties[].email` | string or null | yes |  |
| `parties[].phone` | string or null | yes | E.164 |
| `parties[].notes` | string or null | yes |  |
| `parties[].created_by` | object | yes | Who added it |
| `parties[].created_by.id` | string (uuid) or null | yes |  |
| `parties[].created_by.full_name` | string or null | yes |  |
| `parties[].created_at` | string (date-time) | yes |  |
| `parties[].updated_at` | string (date-time) | yes |  |

**Errors**

- `401` — Unauthorized (shared; see "Shared error responses")
- `403` — PermissionDenied (shared; see "Shared error responses")
- `404` — NotFound (shared; see "Shared error responses")


<a id="op-post-cases-id-parties"></a>
#### `POST /cases/{id}/parties` — Add a party

**Auth:** signed-in staff (`Authorization: Bearer`) · operationId `addCaseParty`

> Allowed for only a paralegal **assigned to the case**, or a supervisor with `edit_cases` **and** `view_all_cases`. A party needs a `role` (`opposing_party`, `witness`, `counsel`, `other`) and a `name`; the rest is optional (a phone with the country code, an email). Adding one is written to the case history. Their names are searchable across cases for the conflict-of-interest check that is coming.
>
> **Retry safely:** send an `Idempotency-Key` header. If the answer is lost, a retry with the same key returns the **original answer** (remembered for 24 hours) instead of doing the work twice.

**Parameters**

| Field | Type | Required | Notes |
|---|---|---|---|
| `id` | string (uuid) (path) | yes | The id of the case |
| `Idempotency-Key` | string (header) |  | Makes the request safe to retry; see "Conventions" above. |

**Request body** (`application/json`, required)

| Field | Type | Required | Notes |
|---|---|---|---|
| `role` | string | yes | one of `opposing_party`, `witness`, `counsel`, `other` |
| `name` | string | yes | length 2–255 |
| `organization` | string or null |  | length 2–255 |
| `email` | string or null (email) |  | Stored lower-case |
| `phone` | string or null |  | A real phone number **with the country code**. Stored as E.164 |
| `notes` | string or null |  | length 0–2000 |

**Response 201** — Added.

| `data` field | Type | Required | Notes |
|---|---|---|---|
| `party` | object | yes |  |
| `party.id` | string (uuid) | yes |  |
| `party.role` | string | yes | one of `opposing_party`, `witness`, `counsel`, `other` |
| `party.name` | string | yes |  |
| `party.organization` | string or null | yes |  |
| `party.email` | string or null | yes |  |
| `party.phone` | string or null | yes | E.164 |
| `party.notes` | string or null | yes |  |
| `party.created_by` | object | yes | Who added it |
| `party.created_by.id` | string (uuid) or null | yes |  |
| `party.created_by.full_name` | string or null | yes |  |
| `party.created_at` | string (date-time) | yes |  |
| `party.updated_at` | string (date-time) | yes |  |

**Errors**

- `400` — BadRequest (shared; see "Shared error responses")
- `401` — Unauthorized (shared; see "Shared error responses")
- `403` — PermissionDenied (shared; see "Shared error responses")
- `404` — NotFound (shared; see "Shared error responses")
- `409` — IdempotencyInProgress (shared; see "Shared error responses")
- `422` — IdempotencyKeyReused (shared; see "Shared error responses")


<a id="op-patch-cases-id-parties-partyid"></a>
#### `PATCH /cases/{id}/parties/{partyId}` — Change a party

**Auth:** signed-in staff (`Authorization: Bearer`) · operationId `updateCaseParty`

> Allowed for only a paralegal **assigned to the case**, or a supervisor with `edit_cases` **and** `view_all_cases`. Send at least one field; `null` or an empty string clears an optional one. Editing is not written to the history (adding and removing are).

**Parameters**

| Field | Type | Required | Notes |
|---|---|---|---|
| `id` | string (uuid) (path) | yes | The id of the case |
| `partyId` | string (uuid) (path) | yes | The id of the party |

**Request body** (`application/json`, required)

| Field | Type | Required | Notes |
|---|---|---|---|
| `role` | string |  | one of `opposing_party`, `witness`, `counsel`, `other` |
| `name` | string |  | length 2–255 |
| `organization` | string or null |  | `null` or an empty string clears it. length 2–255 |
| `email` | string or null (email) |  |  |
| `phone` | string or null |  |  |
| `notes` | string or null |  | length 0–2000 |

**Response 200** — Changed.

| `data` field | Type | Required | Notes |
|---|---|---|---|
| `party` | object | yes |  |
| `party.id` | string (uuid) | yes |  |
| `party.role` | string | yes | one of `opposing_party`, `witness`, `counsel`, `other` |
| `party.name` | string | yes |  |
| `party.organization` | string or null | yes |  |
| `party.email` | string or null | yes |  |
| `party.phone` | string or null | yes | E.164 |
| `party.notes` | string or null | yes |  |
| `party.created_by` | object | yes | Who added it |
| `party.created_by.id` | string (uuid) or null | yes |  |
| `party.created_by.full_name` | string or null | yes |  |
| `party.created_at` | string (date-time) | yes |  |
| `party.updated_at` | string (date-time) | yes |  |

**Errors**

- `400` — BadRequest (shared; see "Shared error responses")
- `401` — Unauthorized (shared; see "Shared error responses")
- `403` — PermissionDenied (shared; see "Shared error responses")
- `404` — NotFound (shared; see "Shared error responses")


<a id="op-delete-cases-id-parties-partyid"></a>
#### `DELETE /cases/{id}/parties/{partyId}` — Remove a party

**Auth:** signed-in staff (`Authorization: Bearer`) · operationId `removeCaseParty`

> Allowed for only a paralegal **assigned to the case**, or a supervisor with `edit_cases` **and** `view_all_cases`. Removing one is written to the case history (who, and the party's name), so the record shows it existed.

**Parameters**

| Field | Type | Required | Notes |
|---|---|---|---|
| `id` | string (uuid) (path) | yes | The id of the case |
| `partyId` | string (uuid) (path) | yes | The id of the party |

**Response 200** — Removed.

| `data` field | Type | Required | Notes |
|---|---|---|---|
| `id` | string (uuid) | yes |  |
| `removed` | `true` | yes |  |

**Errors**

- `400` — BadRequest (shared; see "Shared error responses")
- `401` — Unauthorized (shared; see "Shared error responses")
- `403` — PermissionDenied (shared; see "Shared error responses")
- `404` — NotFound (shared; see "Shared error responses")


### 16. `/cases/:caseId/documents` — Case: Documents

| | |
|---|---|
| Audience | **Staff**: signed in (`RequireAuth`) |
| Frame | Layout > CaseLayout (tabs) |
| Access | any signed-in staff member (the server decides which rows they see) |
| Sidebar | no |
| Status | **Built** (2026-12-17). Browser-checked against a stand-in server that serves the OpenAPI document's own examples and checks every request against it; not yet run against the live server. See `docs/screen-audit.md`. |
| Purpose | The documents of the case. |

**Shows**

- The documents of a case — `GET /cases/{id}/documents` · Anyone who may see the case (otherwise `404`), oldest first.
- A download link for one document — `GET /cases/{id}/documents/{docId}/link` · Anyone who may see the case (otherwise `404`).

**Filters and search** (query parameters the list accepts)

- `include_removed` — boolean  _(GET /cases/{id}/documents)_

**Actions and forms**

- Add documents, step 1: get upload links — `POST /cases/{id}/documents/uploads` · Allowed for only a paralegal **assigned to the case**, or a supervisor with `edit_cases` **and** `view_all_cases` (anyone else who can see the case gets `403`; a case you cannot see is `404`).
- Add documents, step 2: register the uploaded files — `POST /cases/{id}/documents` · Allowed for only a paralegal **assigned to the case**, or a supervisor with `edit_cases` **and** `view_all_cases`.
- Hide a document, with a reason — `POST /cases/{id}/documents/{docId}/remove` · Needs `edit_cases` **and** `view_all_cases` (a supervisor); an assigned paralegal who only works on the case gets `403`.

**Endpoints**


<a id="op-get-cases-id-documents"></a>
#### `GET /cases/{id}/documents` — The documents of a case

**Auth:** signed-in staff (`Authorization: Bearer`) · operationId `listCaseDocuments`

> Anyone who may see the case (otherwise `404`), oldest first. This includes the files the **submitter** attached to the submission the case was made from (`source: "submission"`): they are shown here without being copied.
>
> A hidden document (see remove) is left out unless you ask `include_removed=true`, and **only a supervisor with `edit_cases` and `view_all_cases` ever sees hidden ones**: for everyone else they simply do not exist.
> The text the reader extracts from a document is not in this list: only its `extraction` status.

**Parameters**

| Field | Type | Required | Notes |
|---|---|---|---|
| `id` | string (uuid) (path) | yes | The id of the case |
| `include_removed` | boolean (query) |  | default `false` |

**Response 200** — The documents.

| `data` field | Type | Required | Notes |
|---|---|---|---|
| `documents` | array of objects | yes |  |
| `documents[].id` | string (uuid) | yes |  |
| `documents[].kind` | string | yes | one of `document`, `image`, `audio` |
| `documents[].source` | string | yes | `upload`: staff added it. `submission`: the submitter attached it to the submission this case was made from. one of `upload`, `submission` |
| `documents[].original_name` | string | yes |  |
| `documents[].mime_type` | string | yes |  |
| `documents[].size_bytes` | integer | yes |  |
| `documents[].duration_seconds` | integer or null | yes | Voice notes and recordings only |
| `documents[].description` | string or null | yes |  |
| `documents[].uploaded_by` | object | yes | Who added it (`null` for a file the submitter attached). `full_name` is `null` when you may not see staff profiles |
| `documents[].uploaded_by.id` | string (uuid) or null | yes |  |
| `documents[].uploaded_by.full_name` | string or null | yes |  |
| `documents[].created_at` | string (date-time) | yes |  |
| `documents[].removed` | object | yes | `null` while the document is in view. Only supervisors who may curate documents ever see a hidden one |
| `documents[].removed.at` | string (date-time) or null | yes |  |
| `documents[].removed.by` | object | yes | Who hid it |
| `documents[].removed.by.id` | string (uuid) or null | yes |  |
| `documents[].removed.by.full_name` | string or null | yes |  |
| `documents[].removed.reason` | string | yes |  |
| `documents[].extraction` | object | yes | What the reader (text extraction and transcripts) has done with the file. The extracted text itself is not served here |
| `documents[].extraction.status` | string | yes | one of `none`, `pending`, `done`, `failed` |
| `documents[].extraction.method` | string or null | yes |  |
| `documents[].extraction.at` | string or null (date-time) | yes |  |

**Errors**

- `400` — BadRequest (shared; see "Shared error responses")
- `401` — Unauthorized (shared; see "Shared error responses")
- `403` — PermissionDenied (shared; see "Shared error responses")
- `404` — NotFound (shared; see "Shared error responses")


<a id="op-post-cases-id-documents-uploads"></a>
#### `POST /cases/{id}/documents/uploads` — Add documents, step 1: get upload links

**Auth:** signed-in staff (`Authorization: Bearer`) · operationId `createCaseDocumentUploads`

> Allowed for only a paralegal **assigned to the case**, or a supervisor with `edit_cases` **and** `view_all_cases` (anyone else who can see the case gets `403`; a case you cannot see is `404`). Nothing is stored yet.
>
> Say which files you are going to add (name, kind, type, exact size). You get one single-use upload link per file. **Then `PUT` the raw file** to `upload.url` with `Content-Type` set to `upload.content_type` exactly (no `;charset=` parameters). Links last 2 hours and work only for that file's path. **Then call `POST /cases/{id}/documents`** to register the files.
>
> Limits: at most 10 files per request; documents (PDF, Word, Excel, text) and images up to 25 MB each, audio up to 50 MB. The storage bucket enforces the same limits (HTTP 400 on the upload).
>
> **Retry safely:** send an `Idempotency-Key` header. If the answer is lost, a retry with the same key returns the **original answer** (remembered for 24 hours) instead of doing the work twice.

**Parameters**

| Field | Type | Required | Notes |
|---|---|---|---|
| `id` | string (uuid) (path) | yes | The id of the case |
| `Idempotency-Key` | string (header) |  | Makes the request safe to retry; see "Conventions" above. |

**Request body** (`application/json`, required)

| Field | Type | Required | Notes |
|---|---|---|---|
| `files` | array of objects | yes | 1–10 items |
| `files[].name` | string | yes | The original file name, for display. The storage path uses a cleaned-up version. length 1–255 |
| `files[].kind` | string | yes | one of `document`, `image`, `audio` |
| `files[].mime_type` | string | yes | Exactly this value, no parameters. documents: application/pdf, application/msword, application/vnd.openxmlformats-officedocument.wordprocessingml.document, text/plain, application/vnd.ms-excel, application/vnd.openxmlformats-officedocument.spreadsheetml.sheet; images: image/jpeg, image/png, image/webp, image/heic, image/heif; audio: audio/mpeg, audio/mp4, audio/x-m4a, audio/m4a, audio/webm, audio/wav, audio/x-wav, audio/ogg. Must fit the kind. one of `application/pdf`, `application/msword`, `application/vnd.openxmlformats-officedocument.wordprocessingml.document`, `text/plain`, `application/vnd.ms-excel`, `application/vnd.openxmlformats-officedocument.spreadsheetml.sheet`, `image/jpeg`, `image/png`, `image/webp`, `image/heic`, `image/heif`, `audio/mpeg`, `audio/mp4`, `audio/x-m4a`, `audio/m4a`, `audio/webm`, `audio/wav`, `audio/x-wav`, `audio/ogg` |
| `files[].size_bytes` | integer | yes | Exact size. Documents and images up to 25 MB, audio up to 50 MB. 1…∞ |
| `files[].duration_seconds` | integer |  | Audio only. 1…7200 |
| `↳ rule` |  |  | If `kind` is `document`: `mime_type` is one of `application/pdf`, `application/msword`, `application/vnd.openxmlformats-officedocument.wordprocessingml.document`, `text/plain`, `application/vnd.ms-excel`, `application/vnd.openxmlformats-officedocument.spreadsheetml.sheet`. |
| `↳ rule` |  |  | If `kind` is `image`: `mime_type` is one of `image/jpeg`, `image/png`, `image/webp`, `image/heic`, `image/heif`. |
| `↳ rule` |  |  | If `kind` is `audio`: `mime_type` is one of `audio/mpeg`, `audio/mp4`, `audio/x-m4a`, `audio/m4a`, `audio/webm`, `audio/wav`, `audio/x-wav`, `audio/ogg`. |
| `↳ rule` |  |  | If `kind` is one of `document`, `image`: `duration_seconds` must not be sent. |

**Response 200** — Upload links.

| `data` field | Type | Required | Notes |
|---|---|---|---|
| `expires_in_seconds` | integer | yes |  |
| `files` | array of objects | yes |  |
| `files[].file_id` | string (uuid) | yes |  |
| `files[].path` | string | yes | Send this back, unchanged, in `files[].path` when you register |
| `files[].kind` | string | yes | one of `document`, `image`, `audio` |
| `files[].mime_type` | string | yes |  |
| `files[].size_bytes` | integer | yes |  |
| `files[].upload` | object | yes |  |
| `files[].upload.method` | `"PUT"` | yes |  |
| `files[].upload.url` | string (uri) | yes | The full one-time upload URL; it already contains the token |
| `files[].upload.token` | string | yes |  |
| `files[].upload.content_type` | string | yes | Use exactly this as the `Content-Type` header when uploading |

**Errors**

- `400` — BadRequest (shared; see "Shared error responses")
- `401` — Unauthorized (shared; see "Shared error responses")
- `403` — PermissionDenied (shared; see "Shared error responses")
- `404` — NotFound (shared; see "Shared error responses")
- `409` — IdempotencyInProgress (shared; see "Shared error responses")
- `422` — IdempotencyKeyReused (shared; see "Shared error responses")
- `503` — ServiceUnavailable (shared; see "Shared error responses")


<a id="op-post-cases-id-documents"></a>
#### `POST /cases/{id}/documents` — Add documents, step 2: register the uploaded files

**Auth:** signed-in staff (`Authorization: Bearer`) · operationId `registerCaseDocuments`

> Allowed for only a paralegal **assigned to the case**, or a supervisor with `edit_cases` **and** `view_all_cases`. Send the `path` of each file exactly as step 1 returned it, with its name, kind, type and exact size, and an optional `description` ("the signed lease").
>
> The database checks that **each file really is in storage with the declared size and type**, and refuses everything (`400`, nothing registered) if one is missing or different. A file can be registered once (`409` the second time). Each document is written to the case history (who, and the file name).
>
> **Retry safely:** send an `Idempotency-Key` header. If the answer is lost, a retry with the same key returns the **original answer** (remembered for 24 hours) instead of doing the work twice.

**Parameters**

| Field | Type | Required | Notes |
|---|---|---|---|
| `id` | string (uuid) (path) | yes | The id of the case |
| `Idempotency-Key` | string (header) |  | Makes the request safe to retry; see "Conventions" above. |

**Request body** (`application/json`, required)

| Field | Type | Required | Notes |
|---|---|---|---|
| `files` | array of objects | yes | 1–10 items |
| `files[].path` | string | yes | Exactly what step 1 returned (`<case id>/<file id>-<safe name>`). A file can be listed once. pattern `^[0-9a-f-]{36}/[A-Za-z0-9._-]{1,200}$` |
| `files[].kind` | string | yes | one of `document`, `image`, `audio` |
| `files[].original_name` | string | yes | length 1–255 |
| `files[].mime_type` | string | yes | one of `application/pdf`, `application/msword`, `application/vnd.openxmlformats-officedocument.wordprocessingml.document`, `text/plain`, `application/vnd.ms-excel`, `application/vnd.openxmlformats-officedocument.spreadsheetml.sheet`, `image/jpeg`, `image/png`, `image/webp`, `image/heic`, `image/heif`, `audio/mpeg`, `audio/mp4`, `audio/x-m4a`, `audio/m4a`, `audio/webm`, `audio/wav`, `audio/x-wav`, `audio/ogg` |
| `files[].size_bytes` | integer | yes | The exact size you uploaded. 1…∞ |
| `files[].duration_seconds` | integer |  | Audio only. 1…7200 |
| `files[].description` | string |  | What it is ("the signed lease"). Optional. length 0–1000 |
| `↳ rule` |  |  | If `kind` is `document`: `mime_type` is one of `application/pdf`, `application/msword`, `application/vnd.openxmlformats-officedocument.wordprocessingml.document`, `text/plain`, `application/vnd.ms-excel`, `application/vnd.openxmlformats-officedocument.spreadsheetml.sheet`. |
| `↳ rule` |  |  | If `kind` is `image`: `mime_type` is one of `image/jpeg`, `image/png`, `image/webp`, `image/heic`, `image/heif`. |
| `↳ rule` |  |  | If `kind` is `audio`: `mime_type` is one of `audio/mpeg`, `audio/mp4`, `audio/x-m4a`, `audio/m4a`, `audio/webm`, `audio/wav`, `audio/x-wav`, `audio/ogg`. |
| `↳ rule` |  |  | If `kind` is one of `document`, `image`: `duration_seconds` must not be sent. |

**Response 201** — Registered.

| `data` field | Type | Required | Notes |
|---|---|---|---|
| `documents` | array of objects | yes |  |
| `documents[].id` | string (uuid) | yes |  |
| `documents[].kind` | string | yes | one of `document`, `image`, `audio` |
| `documents[].source` | string | yes | `upload`: staff added it. `submission`: the submitter attached it to the submission this case was made from. one of `upload`, `submission` |
| `documents[].original_name` | string | yes |  |
| `documents[].mime_type` | string | yes |  |
| `documents[].size_bytes` | integer | yes |  |
| `documents[].duration_seconds` | integer or null | yes | Voice notes and recordings only |
| `documents[].description` | string or null | yes |  |
| `documents[].uploaded_by` | object | yes | Who added it (`null` for a file the submitter attached). `full_name` is `null` when you may not see staff profiles |
| `documents[].uploaded_by.id` | string (uuid) or null | yes |  |
| `documents[].uploaded_by.full_name` | string or null | yes |  |
| `documents[].created_at` | string (date-time) | yes |  |
| `documents[].removed` | object | yes | `null` while the document is in view. Only supervisors who may curate documents ever see a hidden one |
| `documents[].removed.at` | string (date-time) or null | yes |  |
| `documents[].removed.by` | object | yes | Who hid it |
| `documents[].removed.by.id` | string (uuid) or null | yes |  |
| `documents[].removed.by.full_name` | string or null | yes |  |
| `documents[].removed.reason` | string | yes |  |
| `documents[].extraction` | object | yes | What the reader (text extraction and transcripts) has done with the file. The extracted text itself is not served here |
| `documents[].extraction.status` | string | yes | one of `none`, `pending`, `done`, `failed` |
| `documents[].extraction.method` | string or null | yes |  |
| `documents[].extraction.at` | string or null (date-time) | yes |  |

**Errors**

- `400` — BadRequest (shared; see "Shared error responses")
- `401` — Unauthorized (shared; see "Shared error responses")
- `403` — PermissionDenied (shared; see "Shared error responses")
- `404` — NotFound (shared; see "Shared error responses")
- `409` — One of the files was already added to a case (`CONFLICT`). It is also `IDEMPOTENCY_IN_PROGRESS` when another request with the same `Idempotency-Key` is still running: wait `Retry-After` seconds and retry with the same key.
- `422` — IdempotencyKeyReused (shared; see "Shared error responses")


<a id="op-get-cases-id-documents-docid-link"></a>
#### `GET /cases/{id}/documents/{docId}/link` — A download link for one document

**Auth:** signed-in staff (`Authorization: Bearer`) · operationId `getCaseDocumentLink`

> Anyone who may see the case (otherwise `404`). Returns a **5-minute** link that saves the file under its original name. The link is created as you: the storage policy lets whoever sees the case read its files, and a hidden document's file is refused to everyone who may not curate documents. Ask again for a fresh link when it expires; never store the link.

**Parameters**

| Field | Type | Required | Notes |
|---|---|---|---|
| `id` | string (uuid) (path) | yes | The id of the case |
| `docId` | string (uuid) (path) | yes | The id of the document |

**Response 200** — The link.

| `data` field | Type | Required | Notes |
|---|---|---|---|
| `document` | object | yes |  |
| `document.id` | string (uuid) | yes |  |
| `document.kind` | string | yes | one of `document`, `image`, `audio` |
| `document.source` | string | yes | `upload`: staff added it. `submission`: the submitter attached it to the submission this case was made from. one of `upload`, `submission` |
| `document.original_name` | string | yes |  |
| `document.mime_type` | string | yes |  |
| `document.size_bytes` | integer | yes |  |
| `document.duration_seconds` | integer or null | yes | Voice notes and recordings only |
| `document.description` | string or null | yes |  |
| `document.uploaded_by` | object | yes | Who added it (`null` for a file the submitter attached). `full_name` is `null` when you may not see staff profiles |
| `document.uploaded_by.id` | string (uuid) or null | yes |  |
| `document.uploaded_by.full_name` | string or null | yes |  |
| `document.created_at` | string (date-time) | yes |  |
| `document.removed` | object | yes | `null` while the document is in view. Only supervisors who may curate documents ever see a hidden one |
| `document.removed.at` | string (date-time) or null | yes |  |
| `document.removed.by` | object | yes | Who hid it |
| `document.removed.by.id` | string (uuid) or null | yes |  |
| `document.removed.by.full_name` | string or null | yes |  |
| `document.removed.reason` | string | yes |  |
| `document.extraction` | object | yes | What the reader (text extraction and transcripts) has done with the file. The extracted text itself is not served here |
| `document.extraction.status` | string | yes | one of `none`, `pending`, `done`, `failed` |
| `document.extraction.method` | string or null | yes |  |
| `document.extraction.at` | string or null (date-time) | yes |  |
| `url` | string (uri) | yes | A short-lived download link. Do not store it |
| `expires_in_seconds` | integer | yes |  |

**Errors**

- `400` — BadRequest (shared; see "Shared error responses")
- `401` — Unauthorized (shared; see "Shared error responses")
- `403` — PermissionDenied (shared; see "Shared error responses")
- `404` — NotFound (shared; see "Shared error responses")
- `503` — ServiceUnavailable (shared; see "Shared error responses")


<a id="op-post-cases-id-documents-docid-remove"></a>
#### `POST /cases/{id}/documents/{docId}/remove` — Hide a document, with a reason

**Auth:** signed-in staff (`Authorization: Bearer`) · operationId `removeCaseDocument`

> Needs `edit_cases` **and** `view_all_cases` (a supervisor); an assigned paralegal who only works on the case gets `403`.
>
> **Nothing is destroyed.** The file and the record stay; the document is flagged with who hid it, when and why (`removed`), logged in the case history, and from then on **only supervisors who may curate documents can still see it or fetch its file**. There is no restore and no delete. A `reason` is required. Hiding it twice is `409`.

**Parameters**

| Field | Type | Required | Notes |
|---|---|---|---|
| `id` | string (uuid) (path) | yes | The id of the case |
| `docId` | string (uuid) (path) | yes | The id of the document |

**Request body** (`application/json`, required)

| Field | Type | Required | Notes |
|---|---|---|---|
| `reason` | string | yes | Why it is being hidden. Kept with the record and in the history. length 2–1000 |

**Response 200** — Hidden.

| `data` field | Type | Required | Notes |
|---|---|---|---|
| `document` | object | yes |  |
| `document.id` | string (uuid) | yes |  |
| `document.kind` | string | yes | one of `document`, `image`, `audio` |
| `document.source` | string | yes | `upload`: staff added it. `submission`: the submitter attached it to the submission this case was made from. one of `upload`, `submission` |
| `document.original_name` | string | yes |  |
| `document.mime_type` | string | yes |  |
| `document.size_bytes` | integer | yes |  |
| `document.duration_seconds` | integer or null | yes | Voice notes and recordings only |
| `document.description` | string or null | yes |  |
| `document.uploaded_by` | object | yes | Who added it (`null` for a file the submitter attached). `full_name` is `null` when you may not see staff profiles |
| `document.uploaded_by.id` | string (uuid) or null | yes |  |
| `document.uploaded_by.full_name` | string or null | yes |  |
| `document.created_at` | string (date-time) | yes |  |
| `document.removed` | object | yes | `null` while the document is in view. Only supervisors who may curate documents ever see a hidden one |
| `document.removed.at` | string (date-time) or null | yes |  |
| `document.removed.by` | object | yes | Who hid it |
| `document.removed.by.id` | string (uuid) or null | yes |  |
| `document.removed.by.full_name` | string or null | yes |  |
| `document.removed.reason` | string | yes |  |
| `document.extraction` | object | yes | What the reader (text extraction and transcripts) has done with the file. The extracted text itself is not served here |
| `document.extraction.status` | string | yes | one of `none`, `pending`, `done`, `failed` |
| `document.extraction.method` | string or null | yes |  |
| `document.extraction.at` | string or null (date-time) | yes |  |

**Errors**

- `400` — BadRequest (shared; see "Shared error responses")
- `401` — Unauthorized (shared; see "Shared error responses")
- `403` — PermissionDenied (shared; see "Shared error responses")
- `404` — NotFound (shared; see "Shared error responses")
- `409` — The document is already hidden (`CONFLICT`).


### 17. `/cases/:caseId/tasks` — Case: Tasks

| | |
|---|---|
| Audience | **Staff**: signed in (`RequireAuth`) |
| Frame | Layout > CaseLayout (tabs) |
| Access | any signed-in staff member (the server decides which rows they see) |
| Sidebar | no |
| Status | **Built** (2026-12-17). Browser-checked against a stand-in server that serves the OpenAPI document's own examples and checks every request against it; not yet run against the live server. See `docs/screen-audit.md`. |
| Purpose | The tasks and deadlines of the case. |

**Shows**

- The tasks and deadlines of a case — `GET /cases/{id}/tasks` · Anyone who may see the case (otherwise `404`).

**Filters and search** (query parameters the list accepts)

- `status` — `open` / `done` / `cancelled`  _(GET /cases/{id}/tasks)_
- `kind` — `task` / `hearing` / `filing_deadline` / `limitation` / `meeting` / `other`  _(GET /cases/{id}/tasks)_
- `assigned_to` — string (uuid) or `me`/`none`. A staff id, `me` (**My tasks**), or `none` (tasks nobody holds).  _(GET /cases/{id}/tasks)_
- `due_from` — string (date). Only tasks due on or after this date (`YYYY-MM-DD`). Tasks with no date are left out when a date filter is used.  _(GET /cases/{id}/tasks)_
- `due_to` — string (date). Only tasks due on or before this date. For **overdue**, send `status=open` and `due_to=` yesterday: the server never decides what "today" is, you do.  _(GET /cases/{id}/tasks)_
- `sort` — `due` / `newest`. `due` (default): the nearest date first, tasks with no date last. `newest`: the most recently added first.  _(GET /cases/{id}/tasks)_

**Paging:** server-paged (`page`, `limit`; the client follows `pagination` and never re-slices).

**Actions and forms**

- Add a task or a date — `POST /cases/{id}/tasks` · Allowed for only a paralegal **assigned to the case**, or a supervisor with `edit_cases` **and** `view_all_cases` (anyone else who can see the case gets `403`; a case you cannot see is `404`).
- Change a task, complete it, cancel it or reopen it — `PATCH /cases/{id}/tasks/{taskId}` · Allowed for only a paralegal **assigned to the case**, or a supervisor with `edit_cases` **and** `view_all_cases`.

**Endpoints**


<a id="op-get-cases-id-tasks"></a>
#### `GET /cases/{id}/tasks` — The tasks and deadlines of a case

**Auth:** signed-in staff (`Authorization: Bearer`) · operationId `listCaseTasks`

> Anyone who may see the case (otherwise `404`). Tasks and the dates that matter in the matter (hearings, filing deadlines, limitation periods, meetings) are one list: filter with `kind`. A page past the end is `200` with an empty list.
>
> Dates are the firm's **local** calendar date (`due_date`, `YYYY-MM-DD`) and time of day (`due_time`, `HH:MM`, 24-hour), with no time zone, so a date never moves for somebody in another zone. `assignee.full_name` is `null` when you may not see staff profiles (you need `view_staff`).

**Parameters**

| Field | Type | Required | Notes |
|---|---|---|---|
| `id` | string (uuid) (path) | yes | The id of the case |
| `status` | string (query) |  | one of `open`, `done`, `cancelled` |
| `kind` | string (query) |  | one of `task`, `hearing`, `filing_deadline`, `limitation`, `meeting`, `other` |
| `assigned_to` | string (uuid) or `me`/`none` (query) |  | A staff id, `me` (**My tasks**), or `none` (tasks nobody holds) |
| `due_from` | string (date) (query) |  | Only tasks due on or after this date (`YYYY-MM-DD`). Tasks with no date are left out when a date filter is used |
| `due_to` | string (date) (query) |  | Only tasks due on or before this date. For **overdue**, send `status=open` and `due_to=` yesterday: the server never decides what "today" is, you do |
| `sort` | string (query) |  | `due` (default): the nearest date first, tasks with no date last. `newest`: the most recently added first. one of `due`, `newest`. default `"due"` |
| `page` | integer (query) |  | 1…∞. default `1` |
| `limit` | integer (query) |  | 1…100. default `20` |

**Response 200** — One page of tasks.

| `data` field | Type | Required | Notes |
|---|---|---|---|
| `tasks` | array of objects | yes |  |
| `tasks[].id` | string (uuid) | yes |  |
| `tasks[].case_id` | string (uuid) | yes |  |
| `tasks[].kind` | string | yes | one of `task`, `hearing`, `filing_deadline`, `limitation`, `meeting`, `other` |
| `tasks[].title` | string | yes |  |
| `tasks[].description` | string or null | yes |  |
| `tasks[].due_date` | string or null | yes | The firm's local calendar date, `YYYY-MM-DD`. `null` for a task with no date. pattern `^\d{4}-\d{2}-\d{2}$` |
| `tasks[].due_time` | string or null | yes | The firm's local time of day, `HH:MM`. `null` when no time was given. pattern `^([01]\d\|2[0-3]):[0-5]\d$` |
| `tasks[].assignee` | object | yes | Who it was given to, or `null`. `full_name` is `null` when you may not see staff profiles |
| `tasks[].assignee.id` | string (uuid) or null | yes |  |
| `tasks[].assignee.full_name` | string or null | yes |  |
| `tasks[].status` | string | yes | one of `open`, `done`, `cancelled` |
| `tasks[].closed` | object | yes | `null` while the task is open; otherwise when it was completed or cancelled, by whom, and (cancelled only) why |
| `tasks[].closed.at` | string (date-time) or null | yes |  |
| `tasks[].closed.by` | object | yes | Who closed it |
| `tasks[].closed.by.id` | string (uuid) or null | yes |  |
| `tasks[].closed.by.full_name` | string or null | yes |  |
| `tasks[].closed.reason` | string or null | yes | Why, for a cancelled task; `null` for a completed one |
| `tasks[].created_by` | object | yes | Who added it |
| `tasks[].created_by.id` | string (uuid) or null | yes |  |
| `tasks[].created_by.full_name` | string or null | yes |  |
| `tasks[].created_at` | string (date-time) | yes |  |
| `tasks[].updated_at` | string (date-time) | yes |  |
| `pagination` | object | yes |  |
| `pagination.page` | integer | yes |  |
| `pagination.limit` | integer | yes |  |
| `pagination.total` | integer | yes | Everything that matches, across all pages |
| `pagination.total_pages` | integer | yes |  |

**Errors**

- `400` — BadRequest (shared; see "Shared error responses")
- `401` — Unauthorized (shared; see "Shared error responses")
- `403` — PermissionDenied (shared; see "Shared error responses")
- `404` — NotFound (shared; see "Shared error responses")


<a id="op-post-cases-id-tasks"></a>
#### `POST /cases/{id}/tasks` — Add a task or a date

**Auth:** signed-in staff (`Authorization: Bearer`) · operationId `addCaseTask`

> Allowed for only a paralegal **assigned to the case**, or a supervisor with `edit_cases` **and** `view_all_cases` (anyone else who can see the case gets `403`; a case you cannot see is `404`).
>
> `kind` is `task` (default: work to be done, a date is optional) or a date that matters in the matter: `hearing`, `filing_deadline`, `limitation`, `meeting`, `other`. **Those need a `due_date`.** A `due_time` needs a `due_date`. A date must be between 2000-01-01 and 2100-12-31 (a typo such as the year 0026 is refused).
> `assigned_to` is optional and may be given only to **somebody who works on this case** (a paralegal assigned to it, or a supervisor who may edit every case) and who is active: otherwise `400`.
> The task starts `open`. The creator and the time are set by the database. Adding one is written to the case history (`task_added`).
>
> **Retry safely:** send an `Idempotency-Key` header. If the answer is lost, a retry with the same key returns the **original answer** (remembered for 24 hours) instead of doing the work twice.

**Parameters**

| Field | Type | Required | Notes |
|---|---|---|---|
| `id` | string (uuid) (path) | yes | The id of the case |
| `Idempotency-Key` | string (header) |  | Makes the request safe to retry; see "Conventions" above. |

**Request body** (`application/json`, required)

| Field | Type | Required | Notes |
|---|---|---|---|
| `kind` | string |  | one of `task`, `hearing`, `filing_deadline`, `limitation`, `meeting`, `other`. default `"task"` |
| `title` | string | yes | length 2–200 |
| `description` | string or null |  | length 0–2000 |
| `due_date` | string or null |  | 2000-01-01 to 2100-12-31. Required for every kind except `task`. pattern `^\d{4}-\d{2}-\d{2}$` |
| `due_time` | string or null |  | Needs a `due_date`. pattern `^([01]\d\|2[0-3]):[0-5]\d$` |
| `assigned_to` | string or null (uuid) |  | Somebody who works on this case, or `null` |
| `↳ rule` |  |  | If `kind` is one of `hearing`, `filing_deadline`, `limitation`, `meeting`, `other`: `due_date` required. |
| `↳ rule` |  |  | If `due_time` is sent (not empty): `due_date` required. |

**Response 201** — Added.

| `data` field | Type | Required | Notes |
|---|---|---|---|
| `task` | object | yes |  |
| `task.id` | string (uuid) | yes |  |
| `task.case_id` | string (uuid) | yes |  |
| `task.kind` | string | yes | one of `task`, `hearing`, `filing_deadline`, `limitation`, `meeting`, `other` |
| `task.title` | string | yes |  |
| `task.description` | string or null | yes |  |
| `task.due_date` | string or null | yes | The firm's local calendar date, `YYYY-MM-DD`. `null` for a task with no date. pattern `^\d{4}-\d{2}-\d{2}$` |
| `task.due_time` | string or null | yes | The firm's local time of day, `HH:MM`. `null` when no time was given. pattern `^([01]\d\|2[0-3]):[0-5]\d$` |
| `task.assignee` | object | yes | Who it was given to, or `null`. `full_name` is `null` when you may not see staff profiles |
| `task.assignee.id` | string (uuid) or null | yes |  |
| `task.assignee.full_name` | string or null | yes |  |
| `task.status` | string | yes | one of `open`, `done`, `cancelled` |
| `task.closed` | object | yes | `null` while the task is open; otherwise when it was completed or cancelled, by whom, and (cancelled only) why |
| `task.closed.at` | string (date-time) or null | yes |  |
| `task.closed.by` | object | yes | Who closed it |
| `task.closed.by.id` | string (uuid) or null | yes |  |
| `task.closed.by.full_name` | string or null | yes |  |
| `task.closed.reason` | string or null | yes | Why, for a cancelled task; `null` for a completed one |
| `task.created_by` | object | yes | Who added it |
| `task.created_by.id` | string (uuid) or null | yes |  |
| `task.created_by.full_name` | string or null | yes |  |
| `task.created_at` | string (date-time) | yes |  |
| `task.updated_at` | string (date-time) | yes |  |

**Errors**

- `400` — BadRequest (shared; see "Shared error responses")
- `401` — Unauthorized (shared; see "Shared error responses")
- `403` — PermissionDenied (shared; see "Shared error responses")
- `404` — NotFound (shared; see "Shared error responses")
- `409` — IdempotencyInProgress (shared; see "Shared error responses")
- `422` — IdempotencyKeyReused (shared; see "Shared error responses")


<a id="op-patch-cases-id-tasks-taskid"></a>
#### `PATCH /cases/{id}/tasks/{taskId}` — Change a task, complete it, cancel it or reopen it

**Auth:** signed-in staff (`Authorization: Bearer`) · operationId `updateCaseTask`

> Allowed for only a paralegal **assigned to the case**, or a supervisor with `edit_cases` **and** `view_all_cases`. Send any of the fields (at least one); `null` (or an empty text) clears `description`, `due_date`, `due_time` and `assigned_to`. **Clearing the due date also clears the time of day.** A dated kind cannot lose its date.
>
> **Status:** `open` -> `done` (completed) or `cancelled`; `done` and `cancelled` -> `open` (to correct a mistake). **Cancelling needs `cancel_reason`** (2 to 1000 characters); a reason with any other status is refused. Who closed it and when are set by the database. A done or cancelled task **cannot be edited until it is reopened** (`409`), and cannot go straight from done to cancelled (`409`).
> **Nothing is ever deleted** (there is no `DELETE`): a task that is no longer needed is cancelled, and it stays on the record.
> Closing or reopening, moving the date or time (`task_rescheduled`: a hearing that moves is exactly what the history is for) and giving it to somebody (`task_assigned`) are written to the case history; editing the title or description is not.

**Parameters**

| Field | Type | Required | Notes |
|---|---|---|---|
| `id` | string (uuid) (path) | yes | The id of the case |
| `taskId` | string (uuid) (path) | yes | The id of the task |

**Request body** (`application/json`, required)

| Field | Type | Required | Notes |
|---|---|---|---|
| `kind` | string |  | one of `task`, `hearing`, `filing_deadline`, `limitation`, `meeting`, `other` |
| `title` | string |  | length 2–200 |
| `description` | string or null |  | `null` or an empty string clears it. length 0–2000 |
| `due_date` | string or null |  | 2000-01-01 to 2100-12-31. `null` clears it (and the time of day with it). pattern `^\d{4}-\d{2}-\d{2}$` |
| `due_time` | string or null |  | `null` clears it. pattern `^([01]\d\|2[0-3]):[0-5]\d$` |
| `assigned_to` | string or null (uuid) |  | Somebody who works on this case, or `null` to take it back |
| `status` | string |  | one of `open`, `done`, `cancelled` |
| `cancel_reason` | string |  | Required when `status` is `cancelled`; refused otherwise. length 2–1000 |
| `↳ rule` |  |  | If `status` is `cancelled`: `cancel_reason` required. Otherwise `cancel_reason` must not be sent. |

**Response 200** — Changed.

| `data` field | Type | Required | Notes |
|---|---|---|---|
| `task` | object | yes |  |
| `task.id` | string (uuid) | yes |  |
| `task.case_id` | string (uuid) | yes |  |
| `task.kind` | string | yes | one of `task`, `hearing`, `filing_deadline`, `limitation`, `meeting`, `other` |
| `task.title` | string | yes |  |
| `task.description` | string or null | yes |  |
| `task.due_date` | string or null | yes | The firm's local calendar date, `YYYY-MM-DD`. `null` for a task with no date. pattern `^\d{4}-\d{2}-\d{2}$` |
| `task.due_time` | string or null | yes | The firm's local time of day, `HH:MM`. `null` when no time was given. pattern `^([01]\d\|2[0-3]):[0-5]\d$` |
| `task.assignee` | object | yes | Who it was given to, or `null`. `full_name` is `null` when you may not see staff profiles |
| `task.assignee.id` | string (uuid) or null | yes |  |
| `task.assignee.full_name` | string or null | yes |  |
| `task.status` | string | yes | one of `open`, `done`, `cancelled` |
| `task.closed` | object | yes | `null` while the task is open; otherwise when it was completed or cancelled, by whom, and (cancelled only) why |
| `task.closed.at` | string (date-time) or null | yes |  |
| `task.closed.by` | object | yes | Who closed it |
| `task.closed.by.id` | string (uuid) or null | yes |  |
| `task.closed.by.full_name` | string or null | yes |  |
| `task.closed.reason` | string or null | yes | Why, for a cancelled task; `null` for a completed one |
| `task.created_by` | object | yes | Who added it |
| `task.created_by.id` | string (uuid) or null | yes |  |
| `task.created_by.full_name` | string or null | yes |  |
| `task.created_at` | string (date-time) | yes |  |
| `task.updated_at` | string (date-time) | yes |  |

**Errors**

- `400` — BadRequest (shared; see "Shared error responses")
- `401` — Unauthorized (shared; see "Shared error responses")
- `403` — PermissionDenied (shared; see "Shared error responses")
- `404` — NotFound (shared; see "Shared error responses")
- `409` — The task is closed (reopen it first) or the step is not allowed (`CONFLICT`).


### 18. `/follow-ups` — Follow-ups

| | |
|---|---|
| Audience | **Staff**: signed in (`RequireAuth`) |
| Frame | Layout (sidebar + top bar) |
| Access | any signed-in staff member (the server decides which rows they see) |
| Sidebar | no (the sidebar item is now "Tasks", `/tasks`) |
| Status | **Redirects to `/tasks`** (2026-12-17). It was a duplicate of the case list. |
| Documentation | **Not in the backend documentation.** The backend's equivalent is `/tasks` (`GET /tasks`). The old path is kept only so existing links and bookmarks still land somewhere useful. |

### 19. `/tasks` — Tasks

| | |
|---|---|
| Audience | **Staff**: signed in (`RequireAuth`) |
| Frame | Layout (sidebar + top bar) |
| Access | any signed-in staff member (the server decides which rows they see) |
| Sidebar | no |
| Status | **Built** (2026-12-17). Browser-checked against a stand-in server that serves the OpenAPI document's own examples and checks every request against it; not yet run against the live server. See `docs/screen-audit.md`. |
| Purpose | Tasks and deadlines across the cases you may see: "my tasks" and a calendar. |

**Shows**

- Tasks and deadlines across cases ("my tasks", a calendar) — `GET /tasks` · The tasks and dates of **every case you may see** (the database decides which; a paralegal sees the cases in their focus areas and those assigned to them).

**Filters and search** (query parameters the list accepts)

- `case_id` — string (uuid). Only the tasks of this case.  _(GET /tasks)_
- `status` — `open` / `done` / `cancelled`  _(GET /tasks)_
- `kind` — `task` / `hearing` / `filing_deadline` / `limitation` / `meeting` / `other`  _(GET /tasks)_
- `assigned_to` — string (uuid) or `me`/`none`. A staff id, `me` (**My tasks**), or `none` (tasks nobody holds).  _(GET /tasks)_
- `due_from` — string (date). Only tasks due on or after this date (`YYYY-MM-DD`). Tasks with no date are left out when a date filter is used.  _(GET /tasks)_
- `due_to` — string (date). Only tasks due on or before this date. For **overdue**, send `status=open` and `due_to=` yesterday: the server never decides what "today" is, you do.  _(GET /tasks)_
- `sort` — `due` / `newest`. `due` (default): the nearest date first, tasks with no date last. `newest`: the most recently added first.  _(GET /tasks)_

**Paging:** server-paged (`page`, `limit`; the client follows `pagination` and never re-slices).

**Endpoints**


<a id="op-get-tasks"></a>
#### `GET /tasks` — Tasks and deadlines across cases ("my tasks", a calendar)

**Auth:** signed-in staff (`Authorization: Bearer`) · operationId `listTasks`

> The tasks and dates of **every case you may see** (the database decides which; a paralegal sees the cases in their focus areas and those assigned to them). Each task says which case it belongs to (`case`).
>
> **My tasks:** `assigned_to=me&status=open`. **This week's calendar:** `due_from=` and `due_to=`. **One case:** `case_id=`. Same dates and filters as `GET /cases/{id}/tasks`.

**Parameters**

| Field | Type | Required | Notes |
|---|---|---|---|
| `case_id` | string (uuid) (query) |  | Only the tasks of this case |
| `status` | string (query) |  | one of `open`, `done`, `cancelled` |
| `kind` | string (query) |  | one of `task`, `hearing`, `filing_deadline`, `limitation`, `meeting`, `other` |
| `assigned_to` | string (uuid) or `me`/`none` (query) |  | A staff id, `me` (**My tasks**), or `none` (tasks nobody holds) |
| `due_from` | string (date) (query) |  | Only tasks due on or after this date (`YYYY-MM-DD`). Tasks with no date are left out when a date filter is used |
| `due_to` | string (date) (query) |  | Only tasks due on or before this date. For **overdue**, send `status=open` and `due_to=` yesterday: the server never decides what "today" is, you do |
| `sort` | string (query) |  | `due` (default): the nearest date first, tasks with no date last. `newest`: the most recently added first. one of `due`, `newest`. default `"due"` |
| `page` | integer (query) |  | 1…∞. default `1` |
| `limit` | integer (query) |  | 1…100. default `20` |

**Response 200** — One page of tasks.

| `data` field | Type | Required | Notes |
|---|---|---|---|
| `tasks` | array of objects | yes |  |
| `tasks[].id` | string (uuid) | yes |  |
| `tasks[].case_id` | string (uuid) | yes |  |
| `tasks[].kind` | string | yes | one of `task`, `hearing`, `filing_deadline`, `limitation`, `meeting`, `other` |
| `tasks[].title` | string | yes |  |
| `tasks[].description` | string or null | yes |  |
| `tasks[].due_date` | string or null | yes | The firm's local calendar date, `YYYY-MM-DD`. `null` for a task with no date. pattern `^\d{4}-\d{2}-\d{2}$` |
| `tasks[].due_time` | string or null | yes | The firm's local time of day, `HH:MM`. `null` when no time was given. pattern `^([01]\d\|2[0-3]):[0-5]\d$` |
| `tasks[].assignee` | object | yes | Who it was given to, or `null`. `full_name` is `null` when you may not see staff profiles |
| `tasks[].assignee.id` | string (uuid) or null | yes |  |
| `tasks[].assignee.full_name` | string or null | yes |  |
| `tasks[].status` | string | yes | one of `open`, `done`, `cancelled` |
| `tasks[].closed` | object | yes | `null` while the task is open; otherwise when it was completed or cancelled, by whom, and (cancelled only) why |
| `tasks[].closed.at` | string (date-time) or null | yes |  |
| `tasks[].closed.by` | object | yes | Who closed it |
| `tasks[].closed.by.id` | string (uuid) or null | yes |  |
| `tasks[].closed.by.full_name` | string or null | yes |  |
| `tasks[].closed.reason` | string or null | yes | Why, for a cancelled task; `null` for a completed one |
| `tasks[].created_by` | object | yes | Who added it |
| `tasks[].created_by.id` | string (uuid) or null | yes |  |
| `tasks[].created_by.full_name` | string or null | yes |  |
| `tasks[].created_at` | string (date-time) | yes |  |
| `tasks[].updated_at` | string (date-time) | yes |  |
| `tasks[].case` | object | yes | The case it belongs to |
| `tasks[].case.id` | string (uuid) or null | yes |  |
| `tasks[].case.reference` | string | yes |  |
| `tasks[].case.title` | string | yes |  |
| `pagination` | object | yes |  |
| `pagination.page` | integer | yes |  |
| `pagination.limit` | integer | yes |  |
| `pagination.total` | integer | yes | Everything that matches, across all pages |
| `pagination.total_pages` | integer | yes |  |

**Errors**

- `400` — BadRequest (shared; see "Shared error responses")
- `401` — Unauthorized (shared; see "Shared error responses")
- `403` — PermissionDenied (shared; see "Shared error responses")


### 20. `/submissions` — Submissions

| | |
|---|---|
| Audience | **Staff**: signed in (`RequireAuth`) |
| Frame | Layout (sidebar + top bar) |
| Access | needs `view_case_submissions or manage_case_submissions` |
| Sidebar | yes, only to those with access |
| Status | **Built** (2026-12-17). Browser-checked against a stand-in server that serves the OpenAPI document's own examples and checks every request against it; not yet run against the live server. See `docs/screen-audit.md`. |
| Purpose | The inbox of case submissions: triage by stage, conflict check and notes. |

**Shows**

- The inbox: list case submissions — `GET /submissions` · Needs `view_case_submissions` or `manage_case_submissions`.

**Filters and search** (query parameters the list accepts)

- `status` — `new` / `in_review` / `accepted` / `declined` / `converted`  _(GET /submissions)_
- `conflict_check` — `pending` / `clear` / `conflict_found`  _(GET /submissions)_
- `urgent` — boolean. `true`: only urgent submissions. `false`: only the others.  _(GET /submissions)_
- `safety` — boolean. `true`: only submissions with a safety concern. `false`: only the others.  _(GET /submissions)_
- `focus_area_id` — string (uuid)  _(GET /submissions)_
- `unassigned` — boolean. `true`: only submissions with no focus area. `false`: only those that have one.  _(GET /submissions)_
- `q` — string. Search in name, email, reference and title, any letter case.  _(GET /submissions)_
- `sort` — `newest` / `oldest` / `priority`  _(GET /submissions)_

**Paging:** server-paged (`page`, `limit`; the client follows `pagination` and never re-slices).

**Endpoints**


<a id="op-get-submissions"></a>
#### `GET /submissions` — The inbox: list case submissions

**Auth:** signed-in staff (`Authorization: Bearer`) · operationId `listSubmissions`

> Needs `view_case_submissions` or `manage_case_submissions`. A page past the end is `200` with an empty `submissions` and the real `total`. Each row is a summary; fetch one submission for everything else.
> `q` searches the submitter's name and email, the reference and the title (at least 2 characters).
>
> Filters combine (all must match): `status`, `conflict_check`, `urgent`, `safety` (true or false), `focus_area_id`, and `unassigned=true` for the submissions where the person was "not sure" of the focus area (`focus_area` is `null`: staff decide).
> Sorting: `newest` (default), `oldest`, or `priority`, the triage order: safety concerns first, then urgent ones, oldest first within each group. A good inbox is `?status=new&sort=priority`.
>
> Stages: `new`, `in_review`, `accepted`, `declined`, `converted`. `converted` means it was turned into a case (see `POST /submissions/{id}/convert`).

**Parameters**

| Field | Type | Required | Notes |
|---|---|---|---|
| `status` | string (query) |  | one of `new`, `in_review`, `accepted`, `declined`, `converted` |
| `conflict_check` | string (query) |  | one of `pending`, `clear`, `conflict_found` |
| `urgent` | boolean (query) |  | `true`: only urgent submissions. `false`: only the others |
| `safety` | boolean (query) |  | `true`: only submissions with a safety concern. `false`: only the others |
| `focus_area_id` | string (uuid) (query) |  |  |
| `unassigned` | boolean (query) |  | `true`: only submissions with no focus area. `false`: only those that have one |
| `q` | string (query) |  | Search in name, email, reference and title, any letter case. length 2–100 |
| `sort` | string (query) |  | one of `newest`, `oldest`, `priority`. default `"newest"` |
| `page` | integer (query) |  | 1…∞. default `1` |
| `limit` | integer (query) |  | 1…100. default `20` |

**Response 200** — One page of submissions.

| `data` field | Type | Required | Notes |
|---|---|---|---|
| `submissions` | array of objects | yes |  |
| `submissions[].id` | string (uuid) | yes |  |
| `submissions[].reference` | string | yes |  |
| `submissions[].status` | string | yes | one of `new`, `in_review`, `accepted`, `declined`, `converted` |
| `submissions[].submitter_type` | string | yes | one of `individual`, `on_behalf_of_someone`, `community_or_group`, `organization` |
| `submissions[].submitter_name` | string | yes |  |
| `submissions[].organization_name` | string or null | yes | Filled for `community_or_group` and `organization` |
| `submissions[].title` | string | yes |  |
| `submissions[].focus_area` | object | yes | `null` = the person was "not sure": staff decide |
| `submissions[].focus_area.id` | string (uuid) or null | yes |  |
| `submissions[].focus_area.name` | string | yes |  |
| `submissions[].focus_area.active` | boolean | yes | `false` = retired |
| `submissions[].is_urgent` | boolean | yes |  |
| `submissions[].safety_concern` | boolean | yes | The person said there is a safety concern: treat these first |
| `submissions[].deadline_date` | string or null | yes | `YYYY-MM-DD` |
| `submissions[].conflict_check` | string | yes | The conflict-of-interest check. A submission can only be accepted when it is `clear`. one of `pending`, `clear`, `conflict_found` |
| `submissions[].created_at` | string (date-time) | yes |  |
| `submissions[].updated_at` | string (date-time) | yes |  |
| `submissions[].reviewed_at` | string or null (date-time) | yes |  |
| `pagination` | object | yes |  |
| `pagination.page` | integer | yes |  |
| `pagination.limit` | integer | yes |  |
| `pagination.total` | integer | yes | Everything that matches, across all pages |
| `pagination.total_pages` | integer | yes |  |

**Errors**

- `400` — BadRequest (shared; see "Shared error responses")
- `401` — Unauthorized (shared; see "Shared error responses")
- `403` — PermissionDenied (shared; see "Shared error responses")


### 21. `/submissions/:submissionId` — Submission

| | |
|---|---|
| Audience | **Staff**: signed in (`RequireAuth`) |
| Frame | Layout (sidebar + top bar) |
| Access | needs `view_case_submissions or manage_case_submissions` |
| Sidebar | no |
| Status | **Built** (2026-12-17). Browser-checked against a stand-in server that serves the OpenAPI document's own examples and checks every request against it; not yet run against the live server. See `docs/screen-audit.md`. |
| Purpose | One submission in full, with its files and history. |

**Shows**

- One submission, in full — `GET /submissions/{id}` · Needs `view_case_submissions` or `manage_case_submissions`.
- A short-lived link to download one file — `GET /submissions/{id}/files/{fileId}/link` · Needs `view_case_submissions` or `manage_case_submissions`.

**Actions and forms**

- Triage: stage, conflict check, notes, message to the submitter — `PATCH /submissions/{id}` · Needs `manage_case_submissions`.
- Turn an accepted submission into a case — `POST /submissions/{id}/convert` · Needs **both** `manage_case_submissions` and `create_cases`.

**Endpoints**


<a id="op-get-submissions-id"></a>
#### `GET /submissions/{id}` — One submission, in full

**Auth:** signed-in staff (`Authorization: Bearer`) · operationId `getSubmission`

> Needs `view_case_submissions` or `manage_case_submissions`. Includes the files (download them with the file link endpoint) and the **history** of every change: who, when, from, to and why (written by the database itself, so it cannot be edited).
> In `events` and `reviewed_by`, a `null` person means nobody acted (the form itself), and `full_name` is `null` when you may not see staff profiles (you need `view_staff` for names).
> This is personal data about people asking for legal help, some of it sensitive (`safety_details`, `prior_actions`): show it only to people who need it.

**Parameters**

| Field | Type | Required | Notes |
|---|---|---|---|
| `id` | string (uuid) (path) | yes | The id of the submission |

**Response 200** — The submission.

| `data` field | Type | Required | Notes |
|---|---|---|---|
| `submission` | object | yes |  |
| `submission.id` | string (uuid) | yes |  |
| `submission.reference` | string | yes |  |
| `submission.status` | string | yes | one of `new`, `in_review`, `accepted`, `declined`, `converted` |
| `submission.submitter_type` | string | yes | one of `individual`, `on_behalf_of_someone`, `community_or_group`, `organization` |
| `submission.submitter_name` | string | yes |  |
| `submission.organization_name` | string or null | yes | Filled for `community_or_group` and `organization` |
| `submission.title` | string | yes |  |
| `submission.focus_area` | object | yes | `null` = the person was "not sure": staff decide |
| `submission.focus_area.id` | string (uuid) or null | yes |  |
| `submission.focus_area.name` | string | yes |  |
| `submission.focus_area.active` | boolean | yes | `false` = retired |
| `submission.is_urgent` | boolean | yes |  |
| `submission.safety_concern` | boolean | yes | The person said there is a safety concern: treat these first |
| `submission.deadline_date` | string or null | yes | `YYYY-MM-DD` |
| `submission.conflict_check` | string | yes | The conflict-of-interest check. A submission can only be accepted when it is `clear`. one of `pending`, `clear`, `conflict_found` |
| `submission.created_at` | string (date-time) | yes |  |
| `submission.updated_at` | string (date-time) | yes |  |
| `submission.reviewed_at` | string or null (date-time) | yes |  |
| `submission.relationship_to_matter` | string | yes | one of `self`, `family_member`, `friend`, `witness`, `community_representative`, `organization_representative`, `other` |
| `submission.submitter_email` | string (email) | yes |  |
| `submission.submitter_phone` | string | yes | E.164, for example `+2348035550142` |
| `submission.preferred_contact_method` | string | yes | one of `email`, `phone_call`, `sms`, `whatsapp` |
| `submission.preferred_language` | string | yes |  |
| `submission.safe_to_leave_message` | boolean | yes | `false`: do not leave a message (other people may see the phone) |
| `submission.submitter_country` | string | yes | ISO 3166-1 alpha-2 |
| `submission.submitter_state` | string | yes |  |
| `submission.submitter_city` | string or null | yes |  |
| `submission.description` | string | yes |  |
| `submission.incident_date` | string or null | yes | `YYYY-MM-DD` |
| `submission.incident_ongoing` | boolean | yes |  |
| `submission.incident_country` | string | yes | Where it happened (decides jurisdiction), often not where the person lives |
| `submission.incident_state` | string | yes |  |
| `submission.incident_city` | string or null | yes |  |
| `submission.other_parties` | string or null | yes | Names on the other side: use them for the conflict-of-interest check |
| `submission.urgency_reason` | string or null | yes |  |
| `submission.safety_details` | string or null | yes | Sensitive |
| `submission.already_in_court` | boolean | yes |  |
| `submission.prior_actions` | string or null | yes | Police report, an earlier lawyer, the court and case number |
| `submission.people_affected` | integer or null | yes |  |
| `submission.desired_outcome` | string or null | yes |  |
| `submission.consent_version` | string | yes | The privacy notice version they agreed to |
| `submission.consent_privacy_at` | string (date-time) | yes |  |
| `submission.acknowledged_no_attorney_client` | boolean | yes |  |
| `submission.consent_to_contact` | boolean | yes |  |
| `submission.reviewed_by` | object | yes | Who last changed it. `full_name` is `null` when you may not see staff profiles (needs `view_staff`) |
| `submission.reviewed_by.id` | string (uuid) or null | yes |  |
| `submission.reviewed_by.full_name` | string or null | yes |  |
| `submission.case` | object | yes | The case this submission became (`status: converted`). `null` when it has not been converted, or when you may not see that case |
| `submission.case.id` | string (uuid) or null | yes |  |
| `submission.case.reference` | string | yes |  |
| `submission.review_notes` | string or null | yes | Internal. Never shown to the submitter |
| `submission.decline_reason` | string or null | yes | Internal: why it was declined. Never shown to the submitter |
| `submission.public_message` | string or null | yes | What the submitter sees when they check on their submission |
| `submission.files` | array of objects | yes |  |
| `submission.files[].id` | string (uuid) | yes |  |
| `submission.files[].kind` | string | yes | one of `document`, `image`, `audio` |
| `submission.files[].original_name` | string | yes |  |
| `submission.files[].mime_type` | string | yes |  |
| `submission.files[].size_bytes` | integer | yes |  |
| `submission.files[].duration_seconds` | integer or null | yes | Voice notes only |
| `submission.files[].created_at` | string (date-time) | yes |  |
| `submission.events` | array of objects | yes | The history, oldest first |
| `submission.events[].id` | integer | yes |  |
| `submission.events[].created_at` | string (date-time) | yes |  |
| `submission.events[].event` | string | yes | one of `submitted`, `status_changed`, `conflict_check_changed` |
| `submission.events[].from_value` | string or null | yes | The previous stage or conflict check |
| `submission.events[].to_value` | string or null | yes | The new stage or conflict check |
| `submission.events[].reason` | string or null | yes | The internal reason given for this change (a decline) |
| `submission.events[].actor` | object | yes | Who did it. `null` = nobody (the form itself). `full_name` is `null` when you may not see staff profiles |
| `submission.events[].actor.id` | string (uuid) or null | yes |  |
| `submission.events[].actor.full_name` | string or null | yes |  |

**Errors**

- `400` — BadRequest (shared; see "Shared error responses")
- `401` — Unauthorized (shared; see "Shared error responses")
- `403` — PermissionDenied (shared; see "Shared error responses")
- `404` — NotFound (shared; see "Shared error responses")


<a id="op-patch-submissions-id"></a>
#### `PATCH /submissions/{id}` — Triage: stage, conflict check, notes, message to the submitter

**Auth:** signed-in staff (`Authorization: Bearer`) · operationId `updateSubmission`

> Needs `manage_case_submissions`. Send at least one field; `null` or an empty string clears a text. Everything else in the body is **ignored**: what the submitter wrote cannot be changed.
>
> **Stages**: you can move a submission to `in_review`, `accepted`, `declined`. Allowed moves (the database enforces them; anything else is `409` with the reason): `new` to `in_review` or `declined`; `in_review` to `accepted` or `declined`; `accepted` or `declined` back to `in_review`. `converted` is set only when the submission is turned into a case, never by hand.
> **Declining needs `decline_reason`** written in the same request (`400` without it) and it must be new text, not the previous reason. It is internal and never shown to the submitter; what they see is `public_message`.
> **Accepting needs the conflict check to be `clear`** (record it first, or in the same request); a submission with `conflict_found` or `pending` cannot be accepted (`409`), but can still be declined. While accepted, the check cannot be changed away from `clear`.
> Who reviewed it and when are recorded by the database, whatever you send, and every change of stage or conflict check is added to the history. Notes-only changes are not.

**Parameters**

| Field | Type | Required | Notes |
|---|---|---|---|
| `id` | string (uuid) (path) | yes | The id of the submission |

**Request body** (`application/json`, required)

| Field | Type | Required | Notes |
|---|---|---|---|
| `status` | string |  | one of `in_review`, `accepted`, `declined` |
| `conflict_check` | string |  | one of `pending`, `clear`, `conflict_found` |
| `review_notes` | string or null |  | Internal notes. `null` or an empty string clears them. length 0–5000 |
| `decline_reason` | string or null |  | Internal. **Required** (2 to 2000 characters) when `status` is `declined`, and it must be new: not the same text as the previous reason. `null` or an empty string clears it. length 0–2000 |
| `public_message` | string or null |  | What the submitter sees. `null` or an empty string clears it. length 0–1000 |

**Response 200** — Updated. The whole submission again.

| `data` field | Type | Required | Notes |
|---|---|---|---|
| `submission` | object | yes |  |
| `submission.id` | string (uuid) | yes |  |
| `submission.reference` | string | yes |  |
| `submission.status` | string | yes | one of `new`, `in_review`, `accepted`, `declined`, `converted` |
| `submission.submitter_type` | string | yes | one of `individual`, `on_behalf_of_someone`, `community_or_group`, `organization` |
| `submission.submitter_name` | string | yes |  |
| `submission.organization_name` | string or null | yes | Filled for `community_or_group` and `organization` |
| `submission.title` | string | yes |  |
| `submission.focus_area` | object | yes | `null` = the person was "not sure": staff decide |
| `submission.focus_area.id` | string (uuid) or null | yes |  |
| `submission.focus_area.name` | string | yes |  |
| `submission.focus_area.active` | boolean | yes | `false` = retired |
| `submission.is_urgent` | boolean | yes |  |
| `submission.safety_concern` | boolean | yes | The person said there is a safety concern: treat these first |
| `submission.deadline_date` | string or null | yes | `YYYY-MM-DD` |
| `submission.conflict_check` | string | yes | The conflict-of-interest check. A submission can only be accepted when it is `clear`. one of `pending`, `clear`, `conflict_found` |
| `submission.created_at` | string (date-time) | yes |  |
| `submission.updated_at` | string (date-time) | yes |  |
| `submission.reviewed_at` | string or null (date-time) | yes |  |
| `submission.relationship_to_matter` | string | yes | one of `self`, `family_member`, `friend`, `witness`, `community_representative`, `organization_representative`, `other` |
| `submission.submitter_email` | string (email) | yes |  |
| `submission.submitter_phone` | string | yes | E.164, for example `+2348035550142` |
| `submission.preferred_contact_method` | string | yes | one of `email`, `phone_call`, `sms`, `whatsapp` |
| `submission.preferred_language` | string | yes |  |
| `submission.safe_to_leave_message` | boolean | yes | `false`: do not leave a message (other people may see the phone) |
| `submission.submitter_country` | string | yes | ISO 3166-1 alpha-2 |
| `submission.submitter_state` | string | yes |  |
| `submission.submitter_city` | string or null | yes |  |
| `submission.description` | string | yes |  |
| `submission.incident_date` | string or null | yes | `YYYY-MM-DD` |
| `submission.incident_ongoing` | boolean | yes |  |
| `submission.incident_country` | string | yes | Where it happened (decides jurisdiction), often not where the person lives |
| `submission.incident_state` | string | yes |  |
| `submission.incident_city` | string or null | yes |  |
| `submission.other_parties` | string or null | yes | Names on the other side: use them for the conflict-of-interest check |
| `submission.urgency_reason` | string or null | yes |  |
| `submission.safety_details` | string or null | yes | Sensitive |
| `submission.already_in_court` | boolean | yes |  |
| `submission.prior_actions` | string or null | yes | Police report, an earlier lawyer, the court and case number |
| `submission.people_affected` | integer or null | yes |  |
| `submission.desired_outcome` | string or null | yes |  |
| `submission.consent_version` | string | yes | The privacy notice version they agreed to |
| `submission.consent_privacy_at` | string (date-time) | yes |  |
| `submission.acknowledged_no_attorney_client` | boolean | yes |  |
| `submission.consent_to_contact` | boolean | yes |  |
| `submission.reviewed_by` | object | yes | Who last changed it. `full_name` is `null` when you may not see staff profiles (needs `view_staff`) |
| `submission.reviewed_by.id` | string (uuid) or null | yes |  |
| `submission.reviewed_by.full_name` | string or null | yes |  |
| `submission.case` | object | yes | The case this submission became (`status: converted`). `null` when it has not been converted, or when you may not see that case |
| `submission.case.id` | string (uuid) or null | yes |  |
| `submission.case.reference` | string | yes |  |
| `submission.review_notes` | string or null | yes | Internal. Never shown to the submitter |
| `submission.decline_reason` | string or null | yes | Internal: why it was declined. Never shown to the submitter |
| `submission.public_message` | string or null | yes | What the submitter sees when they check on their submission |
| `submission.files` | array of objects | yes |  |
| `submission.files[].id` | string (uuid) | yes |  |
| `submission.files[].kind` | string | yes | one of `document`, `image`, `audio` |
| `submission.files[].original_name` | string | yes |  |
| `submission.files[].mime_type` | string | yes |  |
| `submission.files[].size_bytes` | integer | yes |  |
| `submission.files[].duration_seconds` | integer or null | yes | Voice notes only |
| `submission.files[].created_at` | string (date-time) | yes |  |
| `submission.events` | array of objects | yes | The history, oldest first |
| `submission.events[].id` | integer | yes |  |
| `submission.events[].created_at` | string (date-time) | yes |  |
| `submission.events[].event` | string | yes | one of `submitted`, `status_changed`, `conflict_check_changed` |
| `submission.events[].from_value` | string or null | yes | The previous stage or conflict check |
| `submission.events[].to_value` | string or null | yes | The new stage or conflict check |
| `submission.events[].reason` | string or null | yes | The internal reason given for this change (a decline) |
| `submission.events[].actor` | object | yes | Who did it. `null` = nobody (the form itself). `full_name` is `null` when you may not see staff profiles |
| `submission.events[].actor.id` | string (uuid) or null | yes |  |
| `submission.events[].actor.full_name` | string or null | yes |  |

**Errors**

- `400` — BadRequest (shared; see "Shared error responses")
- `401` — Unauthorized (shared; see "Shared error responses")
- `403` — PermissionDenied (shared; see "Shared error responses")
- `404` — NotFound (shared; see "Shared error responses")
- `409` — That change is not allowed from the current stage (`CONFLICT`), with the database's own explanation: a move that skips a stage, accepting without a clear conflict check, changing the check of an accepted submission.


<a id="op-get-submissions-id-files-fileid-link"></a>
#### `GET /submissions/{id}/files/{fileId}/link` — A short-lived link to download one file

**Auth:** signed-in staff (`Authorization: Bearer`) · operationId `getSubmissionFileLink`

> Needs `view_case_submissions` or `manage_case_submissions`. Returns a link that works for **5 minutes**; open it (or fetch it) to download the file, saved under the name the submitter gave it. Ask again when it expires: never store the link.
> The files are private. The link is signed for exactly that file. Voice notes and images are files like any other.

**Parameters**

| Field | Type | Required | Notes |
|---|---|---|---|
| `id` | string (uuid) (path) | yes | The id of the submission |
| `fileId` | string (uuid) (path) | yes | The id of the file (from the submission's `files`) |

**Response 200** — The link.

| `data` field | Type | Required | Notes |
|---|---|---|---|
| `file` | object | yes |  |
| `file.id` | string (uuid) | yes |  |
| `file.kind` | string | yes | one of `document`, `image`, `audio` |
| `file.original_name` | string | yes |  |
| `file.mime_type` | string | yes |  |
| `file.size_bytes` | integer | yes |  |
| `file.duration_seconds` | integer or null | yes | Voice notes only |
| `file.created_at` | string (date-time) | yes |  |
| `url` | string (uri) | yes |  |
| `expires_in_seconds` | integer | yes |  |

**Errors**

- `400` — BadRequest (shared; see "Shared error responses")
- `401` — Unauthorized (shared; see "Shared error responses")
- `403` — PermissionDenied (shared; see "Shared error responses")
- `404` — NotFound (shared; see "Shared error responses")
- `503` — ServiceUnavailable (shared; see "Shared error responses")


<a id="op-post-submissions-id-convert"></a>
#### `POST /submissions/{id}/convert` — Turn an accepted submission into a case

**Auth:** signed-in staff (`Authorization: Bearer`) · operationId `convertSubmission`

> Needs **both** `manage_case_submissions` and `create_cases`. The submission must be `accepted` (so its conflict check is already `clear`). It is copied into a new case as a snapshot: the client's words are kept verbatim, where it happened is kept apart from where the client lives, and urgency and safety details come along. The submission becomes `converted` (the submitter still sees "accepted"), and `case` on the submission shows the case it became. The original submission and its files are not touched.
> The case takes the submission's focus area. If the person was "not sure" (no focus area), send `focus_area_id` (`400` otherwise); it must be one in use. A submission can only ever become **one** case (`409` if it already did, or if it is not accepted).
> The new case is `open` with nobody assigned: continue with `PUT /cases/{id}/assignments`.
>
> **Retry safely:** send an `Idempotency-Key` header. If the answer is lost, a retry with the same key returns the **original answer** (remembered for 24 hours) instead of doing the work twice.

**Parameters**

| Field | Type | Required | Notes |
|---|---|---|---|
| `id` | string (uuid) (path) | yes | The id of the **submission** |
| `Idempotency-Key` | string (header) |  | Makes the request safe to retry; see "Conventions" above. |

**Request body** (`application/json`)

| Field | Type | Required | Notes |
|---|---|---|---|
| `focus_area_id` | string (uuid) |  | Needed only when the submission has no focus area. Must be in use |

**Response 201** — The new case.

| `data` field | Type | Required | Notes |
|---|---|---|---|
| `case` | object | yes |  |
| `case.id` | string (uuid) | yes |  |
| `case.reference` | string | yes |  |
| `case.status` | string | yes | one of `open`, `on_hold`, `closed` |
| `case.outcome` | string or null | yes | How it ended. Only a closed case has one. one of `resolved`, `settled`, `withdrawn`, `referred_out`, `not_pursued`, `other`, `null` |
| `case.title` | string | yes |  |
| `case.client_name` | string | yes |  |
| `case.organization_name` | string or null | yes | Filled for `community_or_group` and `organization` clients |
| `case.focus_area` | object | yes |  |
| `case.focus_area.id` | string (uuid) | yes |  |
| `case.focus_area.name` | string | yes |  |
| `case.focus_area.active` | boolean | yes | `false` = retired |
| `case.is_urgent` | boolean | yes | As a person judged it (a supervisor or paralegal sets this) |
| `case.safety_concern` | boolean | yes | There is a safety concern: treat these first |
| `case.deadline_date` | string or null | yes | `YYYY-MM-DD` |
| `case.lead` | object | yes | Who leads the case. `null` = nobody yet |
| `case.lead.id` | string (uuid) or null | yes |  |
| `case.lead.full_name` | string or null | yes |  |
| `case.assignees` | array of objects | yes | Everyone on the case, the lead first |
| `case.assignees[].id` | string (uuid) | yes |  |
| `case.assignees[].full_name` | string or null | yes |  |
| `case.assignees[].role` | string | yes | one of `lead`, `support` |
| `case.created_at` | string (date-time) | yes |  |
| `case.updated_at` | string (date-time) | yes |  |
| `case.closed_at` | string or null (date-time) | yes |  |
| `case.closing_notes` | string or null | yes | Written when the case was closed |
| `case.closed_by` | object | yes | Who closed it. `full_name` is `null` when you may not see staff profiles |
| `case.closed_by.id` | string (uuid) or null | yes |  |
| `case.closed_by.full_name` | string or null | yes |  |
| `case.description` | string | yes |  |
| `case.client_type` | string | yes | one of `individual`, `on_behalf_of_someone`, `community_or_group`, `organization` |
| `case.client_email` | string or null | yes |  |
| `case.client_phone` | string or null | yes | E.164 |
| `case.preferred_contact_method` | string | yes | one of `email`, `phone_call`, `sms`, `whatsapp` |
| `case.preferred_language` | string | yes |  |
| `case.safe_to_leave_message` | boolean | yes |  |
| `case.client_country` | string | yes | Where the client lives |
| `case.client_state` | string | yes |  |
| `case.client_city` | string or null | yes |  |
| `case.incident_date` | string or null | yes |  |
| `case.incident_ongoing` | boolean | yes |  |
| `case.incident_country` | string | yes | Where it happened (jurisdiction) |
| `case.incident_state` | string | yes |  |
| `case.incident_city` | string or null | yes |  |
| `case.other_parties` | string or null | yes |  |
| `case.urgency_reason` | string or null | yes |  |
| `case.safety_details` | string or null | yes | Sensitive |
| `case.already_in_court` | boolean | yes |  |
| `case.prior_actions` | string or null | yes |  |
| `case.people_affected` | integer or null | yes |  |
| `case.desired_outcome` | string or null | yes |  |
| `case.source_submission` | object | yes | The submission this case was made from. `reference` is `null` when you may not see submissions |
| `case.source_submission.id` | string (uuid) or null | yes |  |
| `case.source_submission.reference` | string or null | yes |  |
| `case.created_by` | object | yes | Who opened it |
| `case.created_by.id` | string (uuid) or null | yes |  |
| `case.created_by.full_name` | string or null | yes |  |
| `case.parties` | array of objects | yes | The other people in the matter (see `GET /cases/{id}/parties`) |
| `case.parties[].id` | string (uuid) | yes |  |
| `case.parties[].role` | string | yes | one of `opposing_party`, `witness`, `counsel`, `other` |
| `case.parties[].name` | string | yes |  |
| `case.parties[].organization` | string or null | yes |  |
| `case.parties[].email` | string or null | yes |  |
| `case.parties[].phone` | string or null | yes | E.164 |
| `case.parties[].notes` | string or null | yes |  |
| `case.parties[].created_by` | object | yes | Who added it |
| `case.parties[].created_by.id` | string (uuid) or null | yes |  |
| `case.parties[].created_by.full_name` | string or null | yes |  |
| `case.parties[].created_at` | string (date-time) | yes |  |
| `case.parties[].updated_at` | string (date-time) | yes |  |
| `case.events` | array of objects | yes | The history, oldest first |
| `case.events[].id` | integer | yes |  |
| `case.events[].created_at` | string (date-time) | yes |  |
| `case.events[].event` | string | yes | one of `created`, `status_changed`, `focus_area_changed`, `urgency_changed`, `assigned`, `unassigned`, `role_changed`, `party_added`, `party_removed`, `document_added`, `document_removed`, `task_added`, `task_status_changed`, `task_rescheduled`, `task_assigned` |
| `case.events[].from_value` | string or null | yes | The previous value: a stage, a focus area id, `"true"`/`"false"` for urgency, or a role |
| `case.events[].to_value` | string or null | yes | The new value |
| `case.events[].reason` | string or null | yes | The outcome when a case is closed, or the reason for a change of urgency |
| `case.events[].detail` | string or null | yes | What it was about: the name of a party that was added or removed (`from_value`/`to_value` hold their role). For `document_added` / `document_removed` it is the file name (the reason a document was hidden is in `reason`). For an `unassigned` entry it says `The staff member was removed` when that person's login was removed from the firm (then `profile` is `null`) |
| `case.events[].actor` | object | yes | Who did it. `null` = the server itself |
| `case.events[].actor.id` | string (uuid) or null | yes |  |
| `case.events[].actor.full_name` | string or null | yes |  |
| `case.events[].profile` | object | yes | The paralegal an assignment event is about (`assigned`, `unassigned`, `role_changed`) |
| `case.events[].profile.id` | string (uuid) or null | yes |  |
| `case.events[].profile.full_name` | string or null | yes |  |

**Errors**

- `400` — BadRequest (shared; see "Shared error responses")
- `401` — Unauthorized (shared; see "Shared error responses")
- `403` — PermissionDenied (shared; see "Shared error responses")
- `404` — NotFound (shared; see "Shared error responses")
- `409` — The submission is not accepted, or was already turned into a case (`CONFLICT`). It is also `IDEMPOTENCY_IN_PROGRESS` when another request with the same `Idempotency-Key` is still running: wait `Retry-After` seconds and retry with the same key.
- `422` — IdempotencyKeyReused (shared; see "Shared error responses")


### 22. `/applications` — Applications

| | |
|---|---|
| Audience | **Staff**: signed in (`RequireAuth`) |
| Frame | Layout (sidebar + top bar) |
| Access | needs `view_paralegal_applications or manage_paralegal_applications` |
| Sidebar | yes, only to those with access |
| Status | **Built** (2026-12-17). Browser-checked against a stand-in server that serves the OpenAPI document's own examples and checks every request against it; not yet run against the live server. See `docs/screen-audit.md`. |
| Purpose | Paralegal applications: stages, notes and files. |

**Shows**

- List applications — `GET /applications` · Needs `view_paralegal_applications` or `manage_paralegal_applications`.

**Filters and search** (query parameters the list accepts)

- `status` — `pending` / `processing` / `accepted` / `rejected` / `withdrawn`  _(GET /applications)_
- `q` — string. Search in name, email and reference, any letter case.  _(GET /applications)_

**Paging:** server-paged (`page`, `limit`; the client follows `pagination` and never re-slices).

**Endpoints**


<a id="op-get-applications"></a>
#### `GET /applications` — List applications

**Auth:** signed-in staff (`Authorization: Bearer`) · operationId `listApplications`

> Needs `view_paralegal_applications` or `manage_paralegal_applications`. Newest first. A page past the end is `200` with an empty `applications` and the real `total`.
> `q` searches name, email and reference (at least 2 characters). Each row is a summary; fetch one application for everything else.
>
> Stages: `pending` (received), `processing` (being reviewed), `accepted`, `rejected`, `withdrawn`.

**Parameters**

| Field | Type | Required | Notes |
|---|---|---|---|
| `status` | string (query) |  | one of `pending`, `processing`, `accepted`, `rejected`, `withdrawn` |
| `q` | string (query) |  | Search in name, email and reference, any letter case. length 2–100 |
| `page` | integer (query) |  | 1…∞. default `1` |
| `limit` | integer (query) |  | 1…100. default `20` |

**Response 200** — One page of applications.

| `data` field | Type | Required | Notes |
|---|---|---|---|
| `applications` | array of objects | yes |  |
| `applications[].id` | string (uuid) | yes |  |
| `applications[].reference` | string | yes |  |
| `applications[].status` | string | yes | one of `pending`, `processing`, `accepted`, `rejected`, `withdrawn` |
| `applications[].full_name` | string | yes |  |
| `applications[].email` | string (email) | yes |  |
| `applications[].phone` | string | yes | E.164, for example `+2348035550142` |
| `applications[].country` | string | yes | ISO 3166-1 alpha-2 |
| `applications[].state` | string | yes |  |
| `applications[].legal_qualification` | string | yes | one of `qualified_lawyer`, `law_graduate`, `law_student`, `paralegal_certificate`, `none` |
| `applications[].years_of_experience` | integer | yes |  |
| `applications[].availability` | string | yes | one of `full_time`, `part_time`, `volunteer`, `flexible` |
| `applications[].created_at` | string (date-time) | yes |  |
| `applications[].updated_at` | string (date-time) | yes |  |
| `applications[].reviewed_at` | string or null (date-time) | yes |  |
| `applications[].invited_profile_id` | string or null (uuid) | yes | The paralegal account made from this application, once invited |
| `applications[].focus_areas` | array of objects | yes |  |
| `applications[].focus_areas[].id` | string (uuid) | yes |  |
| `applications[].focus_areas[].name` | string | yes |  |
| `applications[].focus_areas[].active` | boolean | yes | `false` = retired |
| `pagination` | object | yes |  |
| `pagination.page` | integer | yes |  |
| `pagination.limit` | integer | yes |  |
| `pagination.total` | integer | yes | Everything that matches, across all pages |
| `pagination.total_pages` | integer | yes |  |

**Errors**

- `400` — BadRequest (shared; see "Shared error responses")
- `401` — Unauthorized (shared; see "Shared error responses")
- `403` — PermissionDenied (shared; see "Shared error responses")


### 23. `/applications/:applicationId` — Application

| | |
|---|---|
| Audience | **Staff**: signed in (`RequireAuth`) |
| Frame | Layout (sidebar + top bar) |
| Access | needs `view_paralegal_applications or manage_paralegal_applications` |
| Sidebar | no |
| Status | **Built** (2026-12-17). Browser-checked against a stand-in server that serves the OpenAPI document's own examples and checks every request against it; not yet run against the live server. See `docs/screen-audit.md`. |
| Purpose | One application in full, with its referees, files and history. |

**Shows**

- One application, in full — `GET /applications/{id}` · Needs `view_paralegal_applications` or `manage_paralegal_applications`.
- A short-lived link to download one file — `GET /applications/{id}/files/{fileId}/link` · Needs `view_paralegal_applications` or `manage_paralegal_applications`.

**Actions and forms**

- Move to another stage, write notes — `PATCH /applications/{id}` · Needs `manage_paralegal_applications`.
- Invite an accepted applicant to become a paralegal — `POST /applications/{id}/invite` · Needs **both** `manage_paralegal_applications` and `onboard_paralegals`.

**Endpoints**


<a id="op-get-applications-id"></a>
#### `GET /applications/{id}` — One application, in full

**Auth:** signed-in staff (`Authorization: Bearer`) · operationId `getApplication`

> Needs `view_paralegal_applications` or `manage_paralegal_applications`. Includes both referees, the files (download them with the file link endpoint), and the **history** of every stage change: who, when, from, to and why (written by the database itself, so it cannot be edited).
> In `events` and `reviewed_by`, `actor`/`reviewed_by` is `null` when nobody acted (the applicant or the server did), and `full_name` is `null` when you may not see staff profiles (you need `view_staff` for names).

**Parameters**

| Field | Type | Required | Notes |
|---|---|---|---|
| `id` | string (uuid) (path) | yes | The id of the application |

**Response 200** — The application.

| `data` field | Type | Required | Notes |
|---|---|---|---|
| `application` | object | yes |  |
| `application.id` | string (uuid) | yes |  |
| `application.reference` | string | yes |  |
| `application.status` | string | yes | one of `pending`, `processing`, `accepted`, `rejected`, `withdrawn` |
| `application.full_name` | string | yes |  |
| `application.email` | string (email) | yes |  |
| `application.phone` | string | yes | E.164, for example `+2348035550142` |
| `application.country` | string | yes | ISO 3166-1 alpha-2 |
| `application.state` | string | yes |  |
| `application.legal_qualification` | string | yes | one of `qualified_lawyer`, `law_graduate`, `law_student`, `paralegal_certificate`, `none` |
| `application.years_of_experience` | integer | yes |  |
| `application.availability` | string | yes | one of `full_time`, `part_time`, `volunteer`, `flexible` |
| `application.created_at` | string (date-time) | yes |  |
| `application.updated_at` | string (date-time) | yes |  |
| `application.reviewed_at` | string or null (date-time) | yes |  |
| `application.invited_profile_id` | string or null (uuid) | yes | The paralegal account made from this application, once invited |
| `application.focus_areas` | array of objects | yes |  |
| `application.focus_areas[].id` | string (uuid) | yes |  |
| `application.focus_areas[].name` | string | yes |  |
| `application.focus_areas[].active` | boolean | yes | `false` = retired |
| `application.city` | string or null | yes |  |
| `application.languages` | array of string | yes |  |
| `application.education_level` | string | yes | one of `secondary`, `diploma`, `bachelors`, `masters`, `doctorate`, `other` |
| `application.education_field` | string or null | yes |  |
| `application.education_institution` | string | yes |  |
| `application.education_year` | integer | yes |  |
| `application.legal_credentials` | string or null | yes |  |
| `application.experience_summary` | string | yes |  |
| `application.available_from` | string or null | yes | `YYYY-MM-DD` |
| `application.conflict_details` | string or null | yes | What the applicant disclosed about a possible conflict of interest |
| `application.consent_version` | string | yes | The privacy notice version they agreed to |
| `application.consent_privacy_at` | string (date-time) | yes |  |
| `application.reviewed_by` | object | yes | Who last changed it. `full_name` is `null` when you may not see staff profiles (needs `view_staff`) |
| `application.reviewed_by.id` | string (uuid) or null | yes |  |
| `application.reviewed_by.full_name` | string or null | yes |  |
| `application.review_notes` | string or null | yes | Internal. Never shown to the applicant |
| `application.status_reason` | string or null | yes | Internal: why the latest rejection or withdrawal. Never shown to the applicant |
| `application.public_message` | string or null | yes | What the applicant sees when they check on their application |
| `application.invited_at` | string or null (date-time) | yes |  |
| `application.referees` | array of objects | yes | Both referees, in order. They are only stored: nobody contacts them automatically |
| `application.referees[].position` | integer | yes | one of `1`, `2` |
| `application.referees[].full_name` | string | yes |  |
| `application.referees[].email` | string (email) | yes |  |
| `application.referees[].phone` | string or null | yes |  |
| `application.referees[].relationship` | string | yes |  |
| `application.referees[].organization` | string or null | yes |  |
| `application.files` | array of objects | yes |  |
| `application.files[].id` | string (uuid) | yes |  |
| `application.files[].kind` | string | yes | one of `cv`, `certificate`, `other` |
| `application.files[].original_name` | string | yes |  |
| `application.files[].mime_type` | string | yes |  |
| `application.files[].size_bytes` | integer | yes |  |
| `application.files[].created_at` | string (date-time) | yes |  |
| `application.events` | array of objects | yes | The history, oldest first |
| `application.events[].id` | integer | yes |  |
| `application.events[].created_at` | string (date-time) | yes |  |
| `application.events[].event` | string | yes | one of `submitted`, `status_changed`, `invited` |
| `application.events[].from_status` | string or null | yes |  |
| `application.events[].to_status` | string or null | yes |  |
| `application.events[].reason` | string or null | yes | The internal reason given for this change, if any |
| `application.events[].actor` | object | yes | Who did it. `null` = nobody (the applicant or the server). `full_name` is `null` when you may not see staff profiles |
| `application.events[].actor.id` | string (uuid) or null | yes |  |
| `application.events[].actor.full_name` | string or null | yes |  |
| `application.events[].profile_id` | string or null (uuid) | yes | `invited`: the account that was created |

**Errors**

- `400` — BadRequest (shared; see "Shared error responses")
- `401` — Unauthorized (shared; see "Shared error responses")
- `403` — PermissionDenied (shared; see "Shared error responses")
- `404` — NotFound (shared; see "Shared error responses")


<a id="op-patch-applications-id"></a>
#### `PATCH /applications/{id}` — Move to another stage, write notes

**Auth:** signed-in staff (`Authorization: Bearer`) · operationId `updateApplication`

> Needs `manage_paralegal_applications`. Send at least one field; `null` clears a text field. Everything else in the body (name, email, who reviewed it...) is **ignored**: what the applicant wrote cannot be changed.
>
> **Allowed moves** (the database enforces them; anything else is `409` with the reason): `pending` to `processing`, `rejected` or `withdrawn`; `processing` to `accepted`, `rejected`, `withdrawn` or back to `pending`; `accepted` back to `processing` (only until the person has been invited); `rejected` back to `processing`. `withdrawn` is final.
> **Rejecting or withdrawing needs a `status_reason`** written in the same request (`400` otherwise): it is internal, kept in the history, and never shown to the applicant. What the applicant sees is `public_message`.
> Who reviewed the application and when are recorded by the database, whatever you send. Accepting does **not** create a login: invite the person in a separate step.

**Parameters**

| Field | Type | Required | Notes |
|---|---|---|---|
| `id` | string (uuid) (path) | yes | The id of the application |

**Request body** (`application/json`, required)

| Field | Type | Required | Notes |
|---|---|---|---|
| `status` | string |  | one of `pending`, `processing`, `accepted`, `rejected`, `withdrawn` |
| `review_notes` | string or null |  | Internal notes. `null` or an empty string clears them. length 0–5000 |
| `status_reason` | string or null |  | Internal. **Required** (2 to 2000 characters) when `status` is `rejected` or `withdrawn`, and it must be new: not the same text as the previous reason. `null` or an empty string clears it. length 0–2000 |
| `public_message` | string or null |  | What the applicant sees. `null` or an empty string clears it. length 0–1000 |

**Response 200** — Updated. The whole application again.

| `data` field | Type | Required | Notes |
|---|---|---|---|
| `application` | object | yes |  |
| `application.id` | string (uuid) | yes |  |
| `application.reference` | string | yes |  |
| `application.status` | string | yes | one of `pending`, `processing`, `accepted`, `rejected`, `withdrawn` |
| `application.full_name` | string | yes |  |
| `application.email` | string (email) | yes |  |
| `application.phone` | string | yes | E.164, for example `+2348035550142` |
| `application.country` | string | yes | ISO 3166-1 alpha-2 |
| `application.state` | string | yes |  |
| `application.legal_qualification` | string | yes | one of `qualified_lawyer`, `law_graduate`, `law_student`, `paralegal_certificate`, `none` |
| `application.years_of_experience` | integer | yes |  |
| `application.availability` | string | yes | one of `full_time`, `part_time`, `volunteer`, `flexible` |
| `application.created_at` | string (date-time) | yes |  |
| `application.updated_at` | string (date-time) | yes |  |
| `application.reviewed_at` | string or null (date-time) | yes |  |
| `application.invited_profile_id` | string or null (uuid) | yes | The paralegal account made from this application, once invited |
| `application.focus_areas` | array of objects | yes |  |
| `application.focus_areas[].id` | string (uuid) | yes |  |
| `application.focus_areas[].name` | string | yes |  |
| `application.focus_areas[].active` | boolean | yes | `false` = retired |
| `application.city` | string or null | yes |  |
| `application.languages` | array of string | yes |  |
| `application.education_level` | string | yes | one of `secondary`, `diploma`, `bachelors`, `masters`, `doctorate`, `other` |
| `application.education_field` | string or null | yes |  |
| `application.education_institution` | string | yes |  |
| `application.education_year` | integer | yes |  |
| `application.legal_credentials` | string or null | yes |  |
| `application.experience_summary` | string | yes |  |
| `application.available_from` | string or null | yes | `YYYY-MM-DD` |
| `application.conflict_details` | string or null | yes | What the applicant disclosed about a possible conflict of interest |
| `application.consent_version` | string | yes | The privacy notice version they agreed to |
| `application.consent_privacy_at` | string (date-time) | yes |  |
| `application.reviewed_by` | object | yes | Who last changed it. `full_name` is `null` when you may not see staff profiles (needs `view_staff`) |
| `application.reviewed_by.id` | string (uuid) or null | yes |  |
| `application.reviewed_by.full_name` | string or null | yes |  |
| `application.review_notes` | string or null | yes | Internal. Never shown to the applicant |
| `application.status_reason` | string or null | yes | Internal: why the latest rejection or withdrawal. Never shown to the applicant |
| `application.public_message` | string or null | yes | What the applicant sees when they check on their application |
| `application.invited_at` | string or null (date-time) | yes |  |
| `application.referees` | array of objects | yes | Both referees, in order. They are only stored: nobody contacts them automatically |
| `application.referees[].position` | integer | yes | one of `1`, `2` |
| `application.referees[].full_name` | string | yes |  |
| `application.referees[].email` | string (email) | yes |  |
| `application.referees[].phone` | string or null | yes |  |
| `application.referees[].relationship` | string | yes |  |
| `application.referees[].organization` | string or null | yes |  |
| `application.files` | array of objects | yes |  |
| `application.files[].id` | string (uuid) | yes |  |
| `application.files[].kind` | string | yes | one of `cv`, `certificate`, `other` |
| `application.files[].original_name` | string | yes |  |
| `application.files[].mime_type` | string | yes |  |
| `application.files[].size_bytes` | integer | yes |  |
| `application.files[].created_at` | string (date-time) | yes |  |
| `application.events` | array of objects | yes | The history, oldest first |
| `application.events[].id` | integer | yes |  |
| `application.events[].created_at` | string (date-time) | yes |  |
| `application.events[].event` | string | yes | one of `submitted`, `status_changed`, `invited` |
| `application.events[].from_status` | string or null | yes |  |
| `application.events[].to_status` | string or null | yes |  |
| `application.events[].reason` | string or null | yes | The internal reason given for this change, if any |
| `application.events[].actor` | object | yes | Who did it. `null` = nobody (the applicant or the server). `full_name` is `null` when you may not see staff profiles |
| `application.events[].actor.id` | string (uuid) or null | yes |  |
| `application.events[].actor.full_name` | string or null | yes |  |
| `application.events[].profile_id` | string or null (uuid) | yes | `invited`: the account that was created |

**Errors**

- `400` — BadRequest (shared; see "Shared error responses")
- `401` — Unauthorized (shared; see "Shared error responses")
- `403` — PermissionDenied (shared; see "Shared error responses")
- `404` — NotFound (shared; see "Shared error responses")
- `409` — That move is not allowed from the current stage (`CONFLICT`), with the database's own explanation.


<a id="op-get-applications-id-files-fileid-link"></a>
#### `GET /applications/{id}/files/{fileId}/link` — A short-lived link to download one file

**Auth:** signed-in staff (`Authorization: Bearer`) · operationId `getApplicationFileLink`

> Needs `view_paralegal_applications` or `manage_paralegal_applications`. Returns a link that works for **5 minutes**; open it (or fetch it) to download the file, saved under the name the applicant gave it. Ask again when it expires: never store the link.
> The files are private. The link is signed for exactly that file.

**Parameters**

| Field | Type | Required | Notes |
|---|---|---|---|
| `id` | string (uuid) (path) | yes | The id of the application |
| `fileId` | string (uuid) (path) | yes | The id of the file (from the application's `files`) |

**Response 200** — The link.

| `data` field | Type | Required | Notes |
|---|---|---|---|
| `file` | object | yes |  |
| `file.id` | string (uuid) | yes |  |
| `file.kind` | string | yes | one of `cv`, `certificate`, `other` |
| `file.original_name` | string | yes |  |
| `file.mime_type` | string | yes |  |
| `file.size_bytes` | integer | yes |  |
| `file.created_at` | string (date-time) | yes |  |
| `url` | string (uri) | yes |  |
| `expires_in_seconds` | integer | yes |  |

**Errors**

- `400` — BadRequest (shared; see "Shared error responses")
- `401` — Unauthorized (shared; see "Shared error responses")
- `403` — PermissionDenied (shared; see "Shared error responses")
- `404` — NotFound (shared; see "Shared error responses")
- `503` — ServiceUnavailable (shared; see "Shared error responses")


<a id="op-post-applications-id-invite"></a>
#### `POST /applications/{id}/invite` — Invite an accepted applicant to become a paralegal

**Auth:** signed-in staff (`Authorization: Bearer`) · operationId `inviteApplicant`

> Needs **both** `manage_paralegal_applications` and `onboard_paralegals`. The second, deliberate step after accepting: it uses the normal invitation (the person gets an email and **chooses their own password**; you never see one), creates the paralegal profile from the application's name and email, and links the new account to the application (recorded in its history).
>
> Only an `accepted` application that has not been invited yet can be invited (`409` otherwise). An email that already has an account is `409 ALREADY_EXISTS`.
> The applicant's own focus areas that are **still active** are assigned (a retired one is skipped). That needs `manage_paralegal_focus`; without it, send `assign_focus_areas: false` (`403` otherwise) and assign them later.
>
> `email_sent: false` means the account exists but the email failed: use *Resend invitation* from the staff list. `linked: false` means the account was made and the email sent, but the link back to the application could not be saved (tell the technical team; do not invite again).
>
> **Retry safely:** send an `Idempotency-Key` header. If the answer is lost, a retry with the same key returns the **original answer** (remembered for 24 hours) instead of doing the work twice.

**Parameters**

| Field | Type | Required | Notes |
|---|---|---|---|
| `id` | string (uuid) (path) | yes | The id of the application |
| `Idempotency-Key` | string (header) |  | Makes the request safe to retry; see "Conventions" above. |

**Request body** (`application/json`)

| Field | Type | Required | Notes |
|---|---|---|---|
| `assign_focus_areas` | boolean |  | Assign the applicant's own focus areas that are still active. Needs `manage_paralegal_focus`: send `false` without it. default `true` |

**Response 201** — Invited.

| `data` field | Type | Required | Notes |
|---|---|---|---|
| `user` | object | yes |  |
| `user.id` | string (uuid) | yes |  |
| `user.email` | string (email) | yes |  |
| `user.full_name` | string | yes |  |
| `user.role` | string | yes | Supervisors see everything; paralegals only the cases in their focus areas. one of `supervisor`, `paralegal` |
| `user.title` | string or null | yes | Display label only (Director, Team Lead...). It grants nothing; permissions do |
| `user.status` | string | yes | one of `active`, `suspended` |
| `user.permissions` | object | yes | What the person may do. Only keys that are `true` are granted; a missing key means not granted |
| `user.permissions.view_staff` | boolean |  |  |
| `user.permissions.onboard_paralegals` | boolean |  |  |
| `user.permissions.edit_paralegals` | boolean |  |  |
| `user.permissions.manage_paralegal_status` | boolean |  |  |
| `user.permissions.manage_paralegal_focus` | boolean |  |  |
| `user.permissions.manage_supervisors` | boolean |  |  |
| `user.permissions.manage_focus_areas` | boolean |  |  |
| `user.permissions.view_all_cases` | boolean |  |  |
| `user.permissions.view_focus_cases` | boolean |  |  |
| `user.permissions.create_cases` | boolean |  |  |
| `user.permissions.edit_cases` | boolean |  |  |
| `user.permissions.assign_cases` | boolean |  |  |
| `user.permissions.view_case_submissions` | boolean |  |  |
| `user.permissions.manage_case_submissions` | boolean |  |  |
| `user.permissions.view_paralegal_applications` | boolean |  |  |
| `user.permissions.manage_paralegal_applications` | boolean |  |  |
| `email_sent` | boolean | yes | `false` = the account exists but the email failed: use *Resend invitation* |
| `linked` | boolean | yes | `false` = the account was made, but the link back to the application could not be saved |
| `focus_area_ids` | array of string (uuid) | yes | The focus areas that were assigned |

**Errors**

- `400` — BadRequest (shared; see "Shared error responses")
- `401` — Unauthorized (shared; see "Shared error responses")
- `403` — PermissionDenied (shared; see "Shared error responses")
- `404` — NotFound (shared; see "Shared error responses")
- `409` — Not an accepted application, already invited (`CONFLICT`), or this email already has an account (`ALREADY_EXISTS`). It is also `IDEMPOTENCY_IN_PROGRESS` when another request with the same `Idempotency-Key` is still running: wait `Retry-After` seconds and retry with the same key.
- `422` — IdempotencyKeyReused (shared; see "Shared error responses")
- `429` — TooManyRequests (shared; see "Shared error responses")
- `503` — ServiceUnavailable (shared; see "Shared error responses")


### 24. `/staff` — Staff

| | |
|---|---|
| Audience | **Staff**: signed in (`RequireAuth`) |
| Frame | Layout (sidebar + top bar) |
| Access | needs `view_staff` |
| Sidebar | yes, only to those with access |
| Status | **Built** (2026-12-17). Browser-checked against a stand-in server that serves the OpenAPI document's own examples and checks every request against it; not yet run against the live server. See `docs/screen-audit.md`. |
| Purpose | The team: supervisors and paralegals. |

**Shows**

- List the team — `GET /staff` · Needs `view_staff`.

**Filters and search** (query parameters the list accepts)

- `role` — `supervisor` / `paralegal`  _(GET /staff)_
- `status` — `active` / `suspended`  _(GET /staff)_
- `q` — string. Search in name and email, any letter case.  _(GET /staff)_

**Paging:** server-paged (`page`, `limit`; the client follows `pagination` and never re-slices).

**Endpoints**


<a id="op-get-staff"></a>
#### `GET /staff` — List the team

**Auth:** signed-in staff (`Authorization: Bearer`) · operationId `listStaff`

> Needs `view_staff`. Sorted by name. A page past the end is `200` with an empty `staff` and the real `total`. `q` searches name and email (at least 2 characters).

**Parameters**

| Field | Type | Required | Notes |
|---|---|---|---|
| `role` | string (query) |  | one of `supervisor`, `paralegal` |
| `status` | string (query) |  | one of `active`, `suspended` |
| `q` | string (query) |  | Search in name and email, any letter case. length 2–100 |
| `page` | integer (query) |  | 1…∞. default `1` |
| `limit` | integer (query) |  | 1…100. default `20` |

**Response 200** — One page of people.

| `data` field | Type | Required | Notes |
|---|---|---|---|
| `staff` | array of objects | yes |  |
| `staff[].id` | string (uuid) | yes |  |
| `staff[].email` | string (email) | yes |  |
| `staff[].full_name` | string | yes |  |
| `staff[].role` | string | yes | one of `supervisor`, `paralegal` |
| `staff[].title` | string or null | yes | Display label only (Director, Team Lead...). It grants nothing; permissions do |
| `staff[].status` | string | yes | one of `active`, `suspended` |
| `staff[].permissions` | object | yes | What the person may do. Only keys that are `true` are granted; a missing key means not granted |
| `staff[].permissions.view_staff` | boolean |  |  |
| `staff[].permissions.onboard_paralegals` | boolean |  |  |
| `staff[].permissions.edit_paralegals` | boolean |  |  |
| `staff[].permissions.manage_paralegal_status` | boolean |  |  |
| `staff[].permissions.manage_paralegal_focus` | boolean |  |  |
| `staff[].permissions.manage_supervisors` | boolean |  |  |
| `staff[].permissions.manage_focus_areas` | boolean |  |  |
| `staff[].permissions.view_all_cases` | boolean |  |  |
| `staff[].permissions.view_focus_cases` | boolean |  |  |
| `staff[].permissions.create_cases` | boolean |  |  |
| `staff[].permissions.edit_cases` | boolean |  |  |
| `staff[].permissions.assign_cases` | boolean |  |  |
| `staff[].permissions.view_case_submissions` | boolean |  |  |
| `staff[].permissions.manage_case_submissions` | boolean |  |  |
| `staff[].permissions.view_paralegal_applications` | boolean |  |  |
| `staff[].permissions.manage_paralegal_applications` | boolean |  |  |
| `staff[].is_director` | boolean | yes | The Director is protected: nobody else can suspend, demote, rename or change the permissions of them. Hide those buttons |
| `staff[].created_at` | string (date-time) | yes |  |
| `staff[].activated` | boolean or null | yes | `false`: invited but has not chosen a password yet (offer *Resend invitation*). `null`: could not be checked |
| `staff[].last_sign_in_at` | string or null (date-time) | yes |  |
| `staff[].focus_areas` | array of objects | yes | Only filled for paralegals. A retired one has `active: false` |
| `staff[].focus_areas[].id` | string (uuid) | yes |  |
| `staff[].focus_areas[].name` | string | yes |  |
| `staff[].focus_areas[].active` | boolean | yes |  |
| `pagination` | object | yes |  |
| `pagination.page` | integer | yes |  |
| `pagination.limit` | integer | yes |  |
| `pagination.total` | integer | yes | Everything that matches, across all pages |
| `pagination.total_pages` | integer | yes |  |

**Errors**

- `400` — BadRequest (shared; see "Shared error responses")
- `401` — Unauthorized (shared; see "Shared error responses")
- `403` — PermissionDenied (shared; see "Shared error responses")


### 25. `/staff/history` — Staff history

| | |
|---|---|
| Audience | **Staff**: signed in (`RequireAuth`) |
| Frame | Layout (sidebar + top bar) |
| Access | needs `view_staff` |
| Sidebar | no |
| Status | **Built** (2026-12-17). Browser-checked against a stand-in server that serves the OpenAPI document's own examples and checks every request against it; not yet run against the live server. See `docs/screen-audit.md`. |
| Purpose | Who changed whom: the audit trail of the team. |

**Shows**

- Who changed whom (audit trail) — `GET /staff/history` · Needs `view_staff`.

**Filters and search** (query parameters the list accepts)

- `target_id` — string (uuid). Only what happened to this person.  _(GET /staff/history)_
- `actor_id` — string (uuid). Only what this person did.  _(GET /staff/history)_
- `action` — `created` / `status_changed` / `role_changed` / `permissions_changed` / `name_changed` / `title_changed`  _(GET /staff/history)_

**Paging:** server-paged (`page`, `limit`; the client follows `pagination` and never re-slices).

**Endpoints**


<a id="op-get-staff-history"></a>
#### `GET /staff/history` — Who changed whom (audit trail)

**Auth:** signed-in staff (`Authorization: Bearer`) · operationId `listStaffHistory`

> Needs `view_staff`. Newest first. Everything is optional; for one person's history use `?target_id=`.
> Written by the database itself, so it cannot be forgotten, edited or deleted by anyone. `actor` is `null` when the technical team or the server itself made the change (the first Director, an invitation). A promotion appears as several entries (role, permissions, title) at the same time.
> `details` by `action`: `created` `{ role, title, is_director }`; `status_changed`, `role_changed`, `name_changed`, `title_changed` `{ from, to }`; `permissions_changed` `{ granted: [...], revoked: [...] }`.

**Parameters**

| Field | Type | Required | Notes |
|---|---|---|---|
| `target_id` | string (uuid) (query) |  | Only what happened to this person |
| `actor_id` | string (uuid) (query) |  | Only what this person did |
| `action` | string (query) |  | one of `created`, `status_changed`, `role_changed`, `permissions_changed`, `name_changed`, `title_changed` |
| `page` | integer (query) |  | 1…∞. default `1` |
| `limit` | integer (query) |  | 1…100. default `20` |

**Response 200** — One page of history.

| `data` field | Type | Required | Notes |
|---|---|---|---|
| `history` | array of objects | yes |  |
| `history[].id` | integer | yes |  |
| `history[].created_at` | string (date-time) | yes |  |
| `history[].action` | string | yes | one of `created`, `status_changed`, `role_changed`, `permissions_changed`, `name_changed`, `title_changed` |
| `history[].details` | object | yes | What changed: see the endpoint description |
| `history[].actor` | object | yes | Who did it. `null` = the technical team or the server |
| `history[].actor.id` | string (uuid) or null | yes |  |
| `history[].actor.full_name` | string | yes |  |
| `history[].target` | object | yes | To whom |
| `history[].target.id` | string (uuid) or null | yes |  |
| `history[].target.full_name` | string | yes |  |
| `pagination` | object | yes |  |
| `pagination.page` | integer | yes |  |
| `pagination.limit` | integer | yes |  |
| `pagination.total` | integer | yes | Everything that matches, across all pages |
| `pagination.total_pages` | integer | yes |  |

**Errors**

- `400` — BadRequest (shared; see "Shared error responses")
- `401` — Unauthorized (shared; see "Shared error responses")
- `403` — PermissionDenied (shared; see "Shared error responses")


### 26. `/staff/invite` — Invite staff

| | |
|---|---|
| Audience | **Staff**: signed in (`RequireAuth`) |
| Frame | Layout (sidebar + top bar) |
| Access | needs `onboard_paralegals or manage_supervisors` |
| Sidebar | yes |
| Status | **Built.** Invite a paralegal or a supervisor, resend an invitation, list who has not activated yet. See [invitations.md](invitations.md). |
| Purpose | Invite a paralegal or a supervisor by email. They choose their own password. |


**Actions and forms**

- Invite a paralegal — `POST /staff/paralegals` · Needs the `onboard_paralegals` permission (and `manage_paralegal_focus` as well when `focus_area_ids` is not empty).
- Invite a supervisor — `POST /staff/supervisors` · Needs the `manage_supervisors` permission.

**Endpoints**


<a id="op-post-staff-paralegals"></a>
#### `POST /staff/paralegals` — Invite a paralegal

**Auth:** signed-in staff (`Authorization: Bearer`) · operationId `inviteParalegal`

> Needs the `onboard_paralegals` permission (and `manage_paralegal_focus` as well when `focus_area_ids` is not empty).
> Creates the account and emails the person a one-time activation link; **they choose their own password**. The account is a paralegal with the standard paralegal permissions.
> Focus areas are optional and can be assigned later (a paralegal with none sees no cases yet).
>
> If the account is created but the email cannot be delivered, you still get `201` with `email_sent: false`: use *Resend invitation*. If anything else fails, nothing is left behind.
> Limited to 30 invitations per hour per signed-in person.
>
> **Retry safely:** send an `Idempotency-Key` header. If the answer is lost, a retry with the same key returns the **original answer** (remembered for 24 hours) instead of doing the work twice.

**Parameters**

| Field | Type | Required | Notes |
|---|---|---|---|
| `Idempotency-Key` | string (header) |  | Makes the request safe to retry; see "Conventions" above. |

**Request body** (`application/json`, required)

| Field | Type | Required | Notes |
|---|---|---|---|
| `full_name` | string | yes | length 2–255 |
| `email` | string (email) | yes | length 0–254 |
| `focus_area_ids` | array of string (uuid) |  | Optional. Needs the `manage_paralegal_focus` permission when not empty. 0–20 items. default `[]` |

**Response 201** — Invited.

| `data` field | Type | Required | Notes |
|---|---|---|---|
| `user` | object | yes |  |
| `user.id` | string (uuid) | yes |  |
| `user.email` | string (email) | yes |  |
| `user.full_name` | string | yes |  |
| `user.role` | string | yes | Supervisors see everything; paralegals only the cases in their focus areas. one of `supervisor`, `paralegal` |
| `user.title` | string or null | yes | Display label only (Director, Team Lead...). It grants nothing; permissions do |
| `user.status` | string | yes | one of `active`, `suspended` |
| `user.permissions` | object | yes | What the person may do. Only keys that are `true` are granted; a missing key means not granted |
| `user.permissions.view_staff` | boolean |  |  |
| `user.permissions.onboard_paralegals` | boolean |  |  |
| `user.permissions.edit_paralegals` | boolean |  |  |
| `user.permissions.manage_paralegal_status` | boolean |  |  |
| `user.permissions.manage_paralegal_focus` | boolean |  |  |
| `user.permissions.manage_supervisors` | boolean |  |  |
| `user.permissions.manage_focus_areas` | boolean |  |  |
| `user.permissions.view_all_cases` | boolean |  |  |
| `user.permissions.view_focus_cases` | boolean |  |  |
| `user.permissions.create_cases` | boolean |  |  |
| `user.permissions.edit_cases` | boolean |  |  |
| `user.permissions.assign_cases` | boolean |  |  |
| `user.permissions.view_case_submissions` | boolean |  |  |
| `user.permissions.manage_case_submissions` | boolean |  |  |
| `user.permissions.view_paralegal_applications` | boolean |  |  |
| `user.permissions.manage_paralegal_applications` | boolean |  |  |
| `email_sent` | boolean | yes | false when the account was created but the email could not be delivered: use resend-invite |

**Errors**

- `400` — BadRequest (shared; see "Shared error responses")
- `401` — Unauthorized (shared; see "Shared error responses")
- `403` — You lack the permission (`INSUFFICIENT_PERMISSIONS`), or your account is suspended.
- `409` — Someone with this email already has an account (`ALREADY_EXISTS`). It is also `IDEMPOTENCY_IN_PROGRESS` when another request with the same `Idempotency-Key` is still running: wait `Retry-After` seconds and retry with the same key.
- `422` — IdempotencyKeyReused (shared; see "Shared error responses")
- `429` — TooManyRequests (shared; see "Shared error responses")
- `503` — ServiceUnavailable (shared; see "Shared error responses")


<a id="op-post-staff-supervisors"></a>
#### `POST /staff/supervisors` — Invite a supervisor

**Auth:** signed-in staff (`Authorization: Bearer`) · operationId `inviteSupervisor`

> Needs the `manage_supervisors` permission. Same flow as inviting a paralegal: the person activates the account and chooses their own password.
> `title` is a display label only (Director, Team Lead...); what they may do comes from `preset`:
> - `supervisor_standard` (default): everything except managing other supervisors.
> - `supervisor_full`: everything.
>
> **You cannot give someone a permission you do not hold yourself** (`403 FORBIDDEN`).
>
> **Retry safely:** send an `Idempotency-Key` header. If the answer is lost, a retry with the same key returns the **original answer** (remembered for 24 hours) instead of doing the work twice.

**Parameters**

| Field | Type | Required | Notes |
|---|---|---|---|
| `Idempotency-Key` | string (header) |  | Makes the request safe to retry; see "Conventions" above. |

**Request body** (`application/json`, required)

| Field | Type | Required | Notes |
|---|---|---|---|
| `full_name` | string | yes | length 2–255 |
| `email` | string (email) | yes | length 0–254 |
| `title` | string | yes | Display label only, e.g. Director or Team Lead. length 2–100 |
| `preset` | string |  | What they may do. You cannot grant more than you hold. one of `supervisor_standard`, `supervisor_full`. default `"supervisor_standard"` |

**Response 201** — Invited.

| `data` field | Type | Required | Notes |
|---|---|---|---|
| `user` | object | yes |  |
| `user.id` | string (uuid) | yes |  |
| `user.email` | string (email) | yes |  |
| `user.full_name` | string | yes |  |
| `user.role` | string | yes | Supervisors see everything; paralegals only the cases in their focus areas. one of `supervisor`, `paralegal` |
| `user.title` | string or null | yes | Display label only (Director, Team Lead...). It grants nothing; permissions do |
| `user.status` | string | yes | one of `active`, `suspended` |
| `user.permissions` | object | yes | What the person may do. Only keys that are `true` are granted; a missing key means not granted |
| `user.permissions.view_staff` | boolean |  |  |
| `user.permissions.onboard_paralegals` | boolean |  |  |
| `user.permissions.edit_paralegals` | boolean |  |  |
| `user.permissions.manage_paralegal_status` | boolean |  |  |
| `user.permissions.manage_paralegal_focus` | boolean |  |  |
| `user.permissions.manage_supervisors` | boolean |  |  |
| `user.permissions.manage_focus_areas` | boolean |  |  |
| `user.permissions.view_all_cases` | boolean |  |  |
| `user.permissions.view_focus_cases` | boolean |  |  |
| `user.permissions.create_cases` | boolean |  |  |
| `user.permissions.edit_cases` | boolean |  |  |
| `user.permissions.assign_cases` | boolean |  |  |
| `user.permissions.view_case_submissions` | boolean |  |  |
| `user.permissions.manage_case_submissions` | boolean |  |  |
| `user.permissions.view_paralegal_applications` | boolean |  |  |
| `user.permissions.manage_paralegal_applications` | boolean |  |  |
| `email_sent` | boolean | yes | false when the account was created but the email could not be delivered: use resend-invite |

**Errors**

- `400` — BadRequest (shared; see "Shared error responses")
- `401` — Unauthorized (shared; see "Shared error responses")
- `403` — You lack `manage_supervisors` (`INSUFFICIENT_PERMISSIONS`), or you tried to grant permissions you do not hold (`FORBIDDEN`).
- `409` — Someone with this email already has an account (`ALREADY_EXISTS`). It is also `IDEMPOTENCY_IN_PROGRESS` when another request with the same `Idempotency-Key` is still running: wait `Retry-After` seconds and retry with the same key.
- `422` — IdempotencyKeyReused (shared; see "Shared error responses")
- `429` — TooManyRequests (shared; see "Shared error responses")
- `503` — ServiceUnavailable (shared; see "Shared error responses")


### 27. `/staff/:staffId` — Staff member

| | |
|---|---|
| Audience | **Staff**: signed in (`RequireAuth`) |
| Frame | Layout (sidebar + top bar) |
| Access | needs `view_staff` — or your own id in `:staffId` |
| Sidebar | no |
| Status | **Built** (2026-12-17). Browser-checked against a stand-in server that serves the OpenAPI document's own examples and checks every request against it; not yet run against the live server. See `docs/screen-audit.md`. |
| Purpose | One person: their details, status, permissions and focus areas. |

**Shows**

- One person — `GET /staff/{id}` · Needs `view_staff`, except that anyone may read **their own**.
- A paralegal's focus areas — `GET /staff/{id}/focus-areas` · Allowed for that person themselves, and for anyone with `view_staff` or `manage_paralegal_focus`.

**Actions and forms**

- Change name or title — `PATCH /staff/{id}` · Needs `view_staff` plus `edit_paralegals` (for a paralegal) or `manage_supervisors` (for a supervisor).
- Suspend or reactivate — `PATCH /staff/{id}/status` · Needs `view_staff` plus `manage_paralegal_status` (for a paralegal) or `manage_supervisors` (for a supervisor).
- Change what someone may do — `PATCH /staff/{id}/permissions` · Needs `view_staff` plus `manage_supervisors`.
- Promote to supervisor or demote to paralegal — `PATCH /staff/{id}/role` · Needs `view_staff` plus `manage_supervisors`.
- Replace a paralegal's focus areas — `PUT /staff/{id}/focus-areas` · Needs **both** `manage_paralegal_focus` and `view_staff` (the database function must be able to see the person).
- Resend an invitation — `POST /staff/{id}/resend-invite` · Sends a fresh activation link to someone who has not activated their account yet (the first link expired or was lost).

**Endpoints**


<a id="op-get-staff-id"></a>
#### `GET /staff/{id}` — One person

**Auth:** signed-in staff (`Authorization: Bearer`) · operationId `getStaffMember`

> Needs `view_staff`, except that anyone may read **their own**. `activated: false` means an invitation is still pending (offer *Resend invitation*).

**Parameters**

| Field | Type | Required | Notes |
|---|---|---|---|
| `id` | string (uuid) (path) | yes | The id of the staff member |

**Response 200** — The person.

| `data` field | Type | Required | Notes |
|---|---|---|---|
| `user` | object | yes |  |
| `user.id` | string (uuid) | yes |  |
| `user.email` | string (email) | yes |  |
| `user.full_name` | string | yes |  |
| `user.role` | string | yes | one of `supervisor`, `paralegal` |
| `user.title` | string or null | yes | Display label only (Director, Team Lead...). It grants nothing; permissions do |
| `user.status` | string | yes | one of `active`, `suspended` |
| `user.permissions` | object | yes | What the person may do. Only keys that are `true` are granted; a missing key means not granted |
| `user.permissions.view_staff` | boolean |  |  |
| `user.permissions.onboard_paralegals` | boolean |  |  |
| `user.permissions.edit_paralegals` | boolean |  |  |
| `user.permissions.manage_paralegal_status` | boolean |  |  |
| `user.permissions.manage_paralegal_focus` | boolean |  |  |
| `user.permissions.manage_supervisors` | boolean |  |  |
| `user.permissions.manage_focus_areas` | boolean |  |  |
| `user.permissions.view_all_cases` | boolean |  |  |
| `user.permissions.view_focus_cases` | boolean |  |  |
| `user.permissions.create_cases` | boolean |  |  |
| `user.permissions.edit_cases` | boolean |  |  |
| `user.permissions.assign_cases` | boolean |  |  |
| `user.permissions.view_case_submissions` | boolean |  |  |
| `user.permissions.manage_case_submissions` | boolean |  |  |
| `user.permissions.view_paralegal_applications` | boolean |  |  |
| `user.permissions.manage_paralegal_applications` | boolean |  |  |
| `user.is_director` | boolean | yes | The Director is protected: nobody else can suspend, demote, rename or change the permissions of them. Hide those buttons |
| `user.created_at` | string (date-time) | yes |  |
| `user.activated` | boolean or null | yes | `false`: invited but has not chosen a password yet (offer *Resend invitation*). `null`: could not be checked |
| `user.last_sign_in_at` | string or null (date-time) | yes |  |
| `user.focus_areas` | array of objects | yes | Only filled for paralegals. A retired one has `active: false` |
| `user.focus_areas[].id` | string (uuid) | yes |  |
| `user.focus_areas[].name` | string | yes |  |
| `user.focus_areas[].active` | boolean | yes |  |

**Errors**

- `400` — BadRequest (shared; see "Shared error responses")
- `401` — Unauthorized (shared; see "Shared error responses")
- `403` — PermissionDenied (shared; see "Shared error responses")
- `404` — NotFound (shared; see "Shared error responses")


<a id="op-patch-staff-id"></a>
#### `PATCH /staff/{id}` — Change name or title

**Auth:** signed-in staff (`Authorization: Bearer`) · operationId `updateStaffMember`

> Needs `view_staff` plus `edit_paralegals` (for a paralegal) or `manage_supervisors` (for a supervisor). Send at least one field; `title: null` clears it.
> Anything else in the body (email, role, status, permissions) is **ignored**: those cannot be changed here. Nobody can change the **Director**, except the Director themselves for their own name and title.

**Parameters**

| Field | Type | Required | Notes |
|---|---|---|---|
| `id` | string (uuid) (path) | yes | The id of the staff member |

**Request body** (`application/json`, required)

| Field | Type | Required | Notes |
|---|---|---|---|
| `full_name` | string |  | length 2–255 |
| `title` | string or null |  | `null` clears it. length 2–100 |

**Response 200** — Updated.

| `data` field | Type | Required | Notes |
|---|---|---|---|
| `user` | object | yes |  |
| `user.id` | string (uuid) | yes |  |
| `user.email` | string (email) | yes |  |
| `user.full_name` | string | yes |  |
| `user.role` | string | yes | one of `supervisor`, `paralegal` |
| `user.title` | string or null | yes | Display label only (Director, Team Lead...). It grants nothing; permissions do |
| `user.status` | string | yes | one of `active`, `suspended` |
| `user.permissions` | object | yes | What the person may do. Only keys that are `true` are granted; a missing key means not granted |
| `user.permissions.view_staff` | boolean |  |  |
| `user.permissions.onboard_paralegals` | boolean |  |  |
| `user.permissions.edit_paralegals` | boolean |  |  |
| `user.permissions.manage_paralegal_status` | boolean |  |  |
| `user.permissions.manage_paralegal_focus` | boolean |  |  |
| `user.permissions.manage_supervisors` | boolean |  |  |
| `user.permissions.manage_focus_areas` | boolean |  |  |
| `user.permissions.view_all_cases` | boolean |  |  |
| `user.permissions.view_focus_cases` | boolean |  |  |
| `user.permissions.create_cases` | boolean |  |  |
| `user.permissions.edit_cases` | boolean |  |  |
| `user.permissions.assign_cases` | boolean |  |  |
| `user.permissions.view_case_submissions` | boolean |  |  |
| `user.permissions.manage_case_submissions` | boolean |  |  |
| `user.permissions.view_paralegal_applications` | boolean |  |  |
| `user.permissions.manage_paralegal_applications` | boolean |  |  |
| `user.is_director` | boolean | yes | The Director is protected: nobody else can suspend, demote, rename or change the permissions of them. Hide those buttons |
| `user.created_at` | string (date-time) | yes |  |
| `user.activated` | boolean or null | yes | `false`: invited but has not chosen a password yet (offer *Resend invitation*). `null`: could not be checked |
| `user.last_sign_in_at` | string or null (date-time) | yes |  |
| `user.focus_areas` | array of objects | yes | Only filled for paralegals. A retired one has `active: false` |
| `user.focus_areas[].id` | string (uuid) | yes |  |
| `user.focus_areas[].name` | string | yes |  |
| `user.focus_areas[].active` | boolean | yes |  |

**Errors**

- `400` — BadRequest (shared; see "Shared error responses")
- `401` — Unauthorized (shared; see "Shared error responses")
- `403` — Not allowed (see the description of the `PermissionDenied` response). For example the Director.
- `404` — NotFound (shared; see "Shared error responses")


<a id="op-patch-staff-id-status"></a>
#### `PATCH /staff/{id}/status` — Suspend or reactivate

**Auth:** signed-in staff (`Authorization: Bearer`) · operationId `setStaffStatus`

> Needs `view_staff` plus `manage_paralegal_status` (for a paralegal) or `manage_supervisors` (for a supervisor). **You cannot change your own status**, and nobody can change the Director.
> A suspended person is refused on their **very next request**, even with a login they already hold, and cannot log in or refresh. Nothing is deleted. Setting the status someone already has is fine.

**Parameters**

| Field | Type | Required | Notes |
|---|---|---|---|
| `id` | string (uuid) (path) | yes | The id of the staff member |

**Request body** (`application/json`, required)

| Field | Type | Required | Notes |
|---|---|---|---|
| `status` | string | yes | one of `active`, `suspended` |

**Response 200** — The person, with the new status.

| `data` field | Type | Required | Notes |
|---|---|---|---|
| `user` | object | yes |  |
| `user.id` | string (uuid) | yes |  |
| `user.email` | string (email) | yes |  |
| `user.full_name` | string | yes |  |
| `user.role` | string | yes | one of `supervisor`, `paralegal` |
| `user.title` | string or null | yes | Display label only (Director, Team Lead...). It grants nothing; permissions do |
| `user.status` | string | yes | one of `active`, `suspended` |
| `user.permissions` | object | yes | What the person may do. Only keys that are `true` are granted; a missing key means not granted |
| `user.permissions.view_staff` | boolean |  |  |
| `user.permissions.onboard_paralegals` | boolean |  |  |
| `user.permissions.edit_paralegals` | boolean |  |  |
| `user.permissions.manage_paralegal_status` | boolean |  |  |
| `user.permissions.manage_paralegal_focus` | boolean |  |  |
| `user.permissions.manage_supervisors` | boolean |  |  |
| `user.permissions.manage_focus_areas` | boolean |  |  |
| `user.permissions.view_all_cases` | boolean |  |  |
| `user.permissions.view_focus_cases` | boolean |  |  |
| `user.permissions.create_cases` | boolean |  |  |
| `user.permissions.edit_cases` | boolean |  |  |
| `user.permissions.assign_cases` | boolean |  |  |
| `user.permissions.view_case_submissions` | boolean |  |  |
| `user.permissions.manage_case_submissions` | boolean |  |  |
| `user.permissions.view_paralegal_applications` | boolean |  |  |
| `user.permissions.manage_paralegal_applications` | boolean |  |  |
| `user.is_director` | boolean | yes | The Director is protected: nobody else can suspend, demote, rename or change the permissions of them. Hide those buttons |
| `user.created_at` | string (date-time) | yes |  |
| `user.activated` | boolean or null | yes | `false`: invited but has not chosen a password yet (offer *Resend invitation*). `null`: could not be checked |
| `user.last_sign_in_at` | string or null (date-time) | yes |  |
| `user.focus_areas` | array of objects | yes | Only filled for paralegals. A retired one has `active: false` |
| `user.focus_areas[].id` | string (uuid) | yes |  |
| `user.focus_areas[].name` | string | yes |  |
| `user.focus_areas[].active` | boolean | yes |  |

**Errors**

- `400` — BadRequest (shared; see "Shared error responses")
- `401` — Unauthorized (shared; see "Shared error responses")
- `403` — Not allowed (see the description of the `PermissionDenied` response). For example your own account, or the Director.
- `404` — NotFound (shared; see "Shared error responses")


<a id="op-patch-staff-id-permissions"></a>
#### `PATCH /staff/{id}/permissions` — Change what someone may do

**Auth:** signed-in staff (`Authorization: Bearer`) · operationId `setStaffPermissions`

> Needs `view_staff` plus `manage_supervisors`. Send **either** a `preset` (supervisors only) **or** the `permissions` list, not both.
> `permissions` is the **complete** list for that person: whatever is not `true` is off, so send the full set the screen shows. `{}` switches everything off (on purpose). It works for a paralegal or a supervisor. A permission name that does not exist is a `400`, never silently ignored.
> **You cannot give a power you do not hold yourself**, you cannot change your own, and nobody can change the Director (all `403 FORBIDDEN`). Takes effect on their next request.

**Parameters**

| Field | Type | Required | Notes |
|---|---|---|---|
| `id` | string (uuid) (path) | yes | The id of the staff member |

**Request body** (`application/json`, required)

| Field | Type | Required | Notes |
|---|---|---|---|
| `preset` | string |  | Supervisors only. Standard = everything except managing supervisors; full = everything. one of `supervisor_standard`, `supervisor_full` |
| `permissions` | object |  | What the person may do. Only keys that are `true` are granted; a missing key means not granted |
| `permissions.view_staff` | boolean |  |  |
| `permissions.onboard_paralegals` | boolean |  |  |
| `permissions.edit_paralegals` | boolean |  |  |
| `permissions.manage_paralegal_status` | boolean |  |  |
| `permissions.manage_paralegal_focus` | boolean |  |  |
| `permissions.manage_supervisors` | boolean |  |  |
| `permissions.manage_focus_areas` | boolean |  |  |
| `permissions.view_all_cases` | boolean |  |  |
| `permissions.view_focus_cases` | boolean |  |  |
| `permissions.create_cases` | boolean |  |  |
| `permissions.edit_cases` | boolean |  |  |
| `permissions.assign_cases` | boolean |  |  |
| `permissions.view_case_submissions` | boolean |  |  |
| `permissions.manage_case_submissions` | boolean |  |  |
| `permissions.view_paralegal_applications` | boolean |  |  |
| `permissions.manage_paralegal_applications` | boolean |  |  |
| `↳ rule` |  |  | Exactly one of `preset`, `permissions` must be sent. |

**Response 200** — The person, with the new permissions.

| `data` field | Type | Required | Notes |
|---|---|---|---|
| `user` | object | yes |  |
| `user.id` | string (uuid) | yes |  |
| `user.email` | string (email) | yes |  |
| `user.full_name` | string | yes |  |
| `user.role` | string | yes | one of `supervisor`, `paralegal` |
| `user.title` | string or null | yes | Display label only (Director, Team Lead...). It grants nothing; permissions do |
| `user.status` | string | yes | one of `active`, `suspended` |
| `user.permissions` | object | yes | What the person may do. Only keys that are `true` are granted; a missing key means not granted |
| `user.permissions.view_staff` | boolean |  |  |
| `user.permissions.onboard_paralegals` | boolean |  |  |
| `user.permissions.edit_paralegals` | boolean |  |  |
| `user.permissions.manage_paralegal_status` | boolean |  |  |
| `user.permissions.manage_paralegal_focus` | boolean |  |  |
| `user.permissions.manage_supervisors` | boolean |  |  |
| `user.permissions.manage_focus_areas` | boolean |  |  |
| `user.permissions.view_all_cases` | boolean |  |  |
| `user.permissions.view_focus_cases` | boolean |  |  |
| `user.permissions.create_cases` | boolean |  |  |
| `user.permissions.edit_cases` | boolean |  |  |
| `user.permissions.assign_cases` | boolean |  |  |
| `user.permissions.view_case_submissions` | boolean |  |  |
| `user.permissions.manage_case_submissions` | boolean |  |  |
| `user.permissions.view_paralegal_applications` | boolean |  |  |
| `user.permissions.manage_paralegal_applications` | boolean |  |  |
| `user.is_director` | boolean | yes | The Director is protected: nobody else can suspend, demote, rename or change the permissions of them. Hide those buttons |
| `user.created_at` | string (date-time) | yes |  |
| `user.activated` | boolean or null | yes | `false`: invited but has not chosen a password yet (offer *Resend invitation*). `null`: could not be checked |
| `user.last_sign_in_at` | string or null (date-time) | yes |  |
| `user.focus_areas` | array of objects | yes | Only filled for paralegals. A retired one has `active: false` |
| `user.focus_areas[].id` | string (uuid) | yes |  |
| `user.focus_areas[].name` | string | yes |  |
| `user.focus_areas[].active` | boolean | yes |  |

**Errors**

- `400` — Invalid input (`VALIDATION_ERROR`: an unknown permission, both or neither of preset and permissions) or a preset for a paralegal (`INVALID_INPUT`).
- `401` — Unauthorized (shared; see "Shared error responses")
- `403` — Not allowed (see the description of the `PermissionDenied` response). For example handing out a power you lack.
- `404` — NotFound (shared; see "Shared error responses")


<a id="op-patch-staff-id-role"></a>
#### `PATCH /staff/{id}/role` — Promote to supervisor or demote to paralegal

**Auth:** signed-in staff (`Authorization: Bearer`) · operationId `setStaffRole`

> Needs `view_staff` plus `manage_supervisors`. **Promote** a paralegal: `title` is required and `preset` defaults to `supervisor_standard`. **Demote** a supervisor: send only `role`; they get the standard paralegal permissions and their title is cleared.
> Role, permissions and title change together, so nobody is left half-changed. A promotion also removes the person's focus areas (they only mean something for paralegals). `400` if they already have that role. You cannot change your own role, give a power you lack, or change the Director.

**Parameters**

| Field | Type | Required | Notes |
|---|---|---|---|
| `id` | string (uuid) (path) | yes | The id of the staff member |

**Request body** (`application/json`, required)

| Field | Type | Required | Notes |
|---|---|---|---|
| `variant role = "supervisor"` | object |  | one of several shapes; the fields below apply to this one |
| `role` | `"supervisor"` | yes |  |
| `title` | string | yes | Display label, e.g. Team Lead. length 2–100 |
| `preset` | string |  | one of `supervisor_standard`, `supervisor_full`. default `"supervisor_standard"` |
| `variant role = "paralegal"` | object |  | one of several shapes; the fields below apply to this one |
| `role` | `"paralegal"` | yes |  |

**Response 200** — The person, with the new role.

| `data` field | Type | Required | Notes |
|---|---|---|---|
| `user` | object | yes |  |
| `user.id` | string (uuid) | yes |  |
| `user.email` | string (email) | yes |  |
| `user.full_name` | string | yes |  |
| `user.role` | string | yes | one of `supervisor`, `paralegal` |
| `user.title` | string or null | yes | Display label only (Director, Team Lead...). It grants nothing; permissions do |
| `user.status` | string | yes | one of `active`, `suspended` |
| `user.permissions` | object | yes | What the person may do. Only keys that are `true` are granted; a missing key means not granted |
| `user.permissions.view_staff` | boolean |  |  |
| `user.permissions.onboard_paralegals` | boolean |  |  |
| `user.permissions.edit_paralegals` | boolean |  |  |
| `user.permissions.manage_paralegal_status` | boolean |  |  |
| `user.permissions.manage_paralegal_focus` | boolean |  |  |
| `user.permissions.manage_supervisors` | boolean |  |  |
| `user.permissions.manage_focus_areas` | boolean |  |  |
| `user.permissions.view_all_cases` | boolean |  |  |
| `user.permissions.view_focus_cases` | boolean |  |  |
| `user.permissions.create_cases` | boolean |  |  |
| `user.permissions.edit_cases` | boolean |  |  |
| `user.permissions.assign_cases` | boolean |  |  |
| `user.permissions.view_case_submissions` | boolean |  |  |
| `user.permissions.manage_case_submissions` | boolean |  |  |
| `user.permissions.view_paralegal_applications` | boolean |  |  |
| `user.permissions.manage_paralegal_applications` | boolean |  |  |
| `user.is_director` | boolean | yes | The Director is protected: nobody else can suspend, demote, rename or change the permissions of them. Hide those buttons |
| `user.created_at` | string (date-time) | yes |  |
| `user.activated` | boolean or null | yes | `false`: invited but has not chosen a password yet (offer *Resend invitation*). `null`: could not be checked |
| `user.last_sign_in_at` | string or null (date-time) | yes |  |
| `user.focus_areas` | array of objects | yes | Only filled for paralegals. A retired one has `active: false` |
| `user.focus_areas[].id` | string (uuid) | yes |  |
| `user.focus_areas[].name` | string | yes |  |
| `user.focus_areas[].active` | boolean | yes |  |

**Errors**

- `400` — Invalid input (`VALIDATION_ERROR`, for example a promotion without a title) or the person already has that role (`INVALID_INPUT`).
- `401` — Unauthorized (shared; see "Shared error responses")
- `403` — Not allowed (see the description of the `PermissionDenied` response). For example the Director.
- `404` — NotFound (shared; see "Shared error responses")


<a id="op-get-staff-id-focus-areas"></a>
#### `GET /staff/{id}/focus-areas` — A paralegal's focus areas

**Auth:** signed-in staff (`Authorization: Bearer`) · operationId `getParalegalFocusAreas`

> Allowed for that person themselves, and for anyone with `view_staff` or `manage_paralegal_focus`. Sorted by name. A retired area the person still has shows `active: false`.

**Parameters**

| Field | Type | Required | Notes |
|---|---|---|---|
| `id` | string (uuid) (path) | yes | The id of the staff member (a paralegal) |

**Response 200** — Their focus areas (empty if none).

| `data` field | Type | Required | Notes |
|---|---|---|---|
| `focus_areas` | array of objects | yes |  |
| `focus_areas[].id` | string (uuid) | yes |  |
| `focus_areas[].name` | string | yes |  |
| `focus_areas[].description` | string or null | yes |  |
| `focus_areas[].active` | boolean | yes |  |
| `focus_areas[].created_at` | string (date-time) | yes |  |
| `focus_areas[].assigned_at` | string (date-time) | yes | When the person was given this focus area |
| `focus_areas[].assigned_by` | string (uuid) or null | yes | Who gave it (empty if that person no longer exists) |

**Errors**

- `400` — BadRequest (shared; see "Shared error responses")
- `401` — Unauthorized (shared; see "Shared error responses")
- `403` — PermissionDenied (shared; see "Shared error responses")
- `404` — NotFound (shared; see "Shared error responses")


<a id="op-put-staff-id-focus-areas"></a>
#### `PUT /staff/{id}/focus-areas` — Replace a paralegal's focus areas

**Auth:** signed-in staff (`Authorization: Bearer`) · operationId `replaceParalegalFocusAreas`

> Needs **both** `manage_paralegal_focus` and `view_staff` (the database function must be able to see the person). Send the **full** list the screen shows, not just the changes. `[]` removes them all, and the key is required so an empty list is always on purpose.
> **All or nothing**: if any rule fails the person keeps what they had. Rules (each is a `400 INVALID_INPUT` with a message you can show): every area must exist; a **retired** area cannot be newly assigned (one the person already has may stay); the person must be a paralegal. At most 20, no duplicates.

**Parameters**

| Field | Type | Required | Notes |
|---|---|---|---|
| `id` | string (uuid) (path) | yes | The id of the staff member (a paralegal) |

**Request body** (`application/json`, required)

| Field | Type | Required | Notes |
|---|---|---|---|
| `focus_area_ids` | array of string (uuid) | yes | The complete list. `[]` removes them all. 0–20 items |

**Response 200** — The new list.

| `data` field | Type | Required | Notes |
|---|---|---|---|
| `focus_areas` | array of objects | yes |  |
| `focus_areas[].id` | string (uuid) | yes |  |
| `focus_areas[].name` | string | yes |  |
| `focus_areas[].description` | string or null | yes |  |
| `focus_areas[].active` | boolean | yes |  |
| `focus_areas[].created_at` | string (date-time) | yes |  |
| `focus_areas[].assigned_at` | string (date-time) | yes | When the person was given this focus area |
| `focus_areas[].assigned_by` | string (uuid) or null | yes | Who gave it (empty if that person no longer exists) |

**Errors**

- `400` — Invalid input (`VALIDATION_ERROR`) or one of the rules above (`INVALID_INPUT`).
- `401` — Unauthorized (shared; see "Shared error responses")
- `403` — PermissionDenied (shared; see "Shared error responses")
- `404` — NotFound (shared; see "Shared error responses")


<a id="op-post-staff-id-resend-invite"></a>
#### `POST /staff/{id}/resend-invite` — Resend an invitation

**Auth:** signed-in staff (`Authorization: Bearer`) · operationId `resendInvite`

> Sends a fresh activation link to someone who has not activated their account yet (the first link expired or was lost).
> Needs `onboard_paralegals` for a paralegal, or `manage_supervisors` for a supervisor. No body is needed.
> `409` if they have already activated (they can use "Forgot password") or the account is suspended.
>
> **Retry safely:** send an `Idempotency-Key` header. If the answer is lost, a retry with the same key returns the **original answer** (remembered for 24 hours) instead of doing the work twice.

**Parameters**

| Field | Type | Required | Notes |
|---|---|---|---|
| `id` | string (uuid) (path) | yes | The id of the staff member (from the invite response) |
| `Idempotency-Key` | string (header) |  | Makes the request safe to retry; see "Conventions" above. |

**Response 200** — A new link was generated.

| `data` field | Type | Required | Notes |
|---|---|---|---|
| `email_sent` | boolean | yes |  |

**Errors**

- `400` — BadRequest (shared; see "Shared error responses")
- `401` — Unauthorized (shared; see "Shared error responses")
- `403` — You lack the permission for that kind of person.
- `404` — No such staff member.
- `409` — Already activated, or suspended. It is also `IDEMPOTENCY_IN_PROGRESS` when another request with the same `Idempotency-Key` is still running: wait `Retry-After` seconds and retry with the same key.
- `422` — IdempotencyKeyReused (shared; see "Shared error responses")
- `429` — TooManyRequests (shared; see "Shared error responses")
- `503` — ServiceUnavailable (shared; see "Shared error responses")


### 28. `/focus-areas` — Focus areas

| | |
|---|---|
| Audience | **Staff**: signed in (`RequireAuth`) |
| Frame | Layout (sidebar + top bar) |
| Access | any signed-in staff member (the server decides which rows they see) |
| Sidebar | yes |
| Status | **Built** (2026-12-17). Browser-checked against a stand-in server that serves the OpenAPI document's own examples and checks every request against it; not yet run against the live server. See `docs/screen-audit.md`. |
| Purpose | The categories cases belong to. |

**Shows**

- List focus areas — `GET /focus-areas` · Any active staff member (paralegals too).

**Filters and search** (query parameters the list accepts)

- `active` — boolean. `true`: only active. `false`: only retired. Omit for all.  _(GET /focus-areas)_

**Actions and forms**

- Create a focus area — `POST /focus-areas` · Needs the **`manage_focus_areas`** permission.
- Rename, describe, retire or restore a focus area — `PATCH /focus-areas/{id}` · Needs the **`manage_focus_areas`** permission.

**Endpoints**

- `GET /focus-areas` — List focus areas: described in full [above](#op-get-focus-areas).

<a id="op-post-focus-areas"></a>
#### `POST /focus-areas` — Create a focus area

**Auth:** signed-in staff (`Authorization: Bearer`) · operationId `createFocusArea`

> Needs the **`manage_focus_areas`** permission. The name is 2 to 100 characters and **unique ignoring upper/lower case**. Spaces around the text are trimmed. Other fields are ignored: a new focus area is always active.
> The description is shown on the public form, so keep it short and never put internal notes in it.
>
> **Retry safely:** send an `Idempotency-Key` header. If the answer is lost, a retry with the same key returns the **original answer** (remembered for 24 hours) instead of doing the work twice.

**Parameters**

| Field | Type | Required | Notes |
|---|---|---|---|
| `Idempotency-Key` | string (header) |  | Makes the request safe to retry; see "Conventions" above. |

**Request body** (`application/json`, required)

| Field | Type | Required | Notes |
|---|---|---|---|
| `name` | string | yes | length 2–100 |
| `description` | string |  | Optional. Empty means none. length 0–500 |

**Response 201** — Created.

| `data` field | Type | Required | Notes |
|---|---|---|---|
| `focus_area` | object | yes |  |
| `focus_area.id` | string (uuid) | yes |  |
| `focus_area.name` | string | yes | 2 to 100 characters, unique ignoring letter case |
| `focus_area.description` | string or null | yes | Shown publicly on the case-submission form |
| `focus_area.active` | boolean | yes | `false` = retired |
| `focus_area.created_at` | string (date-time) | yes |  |

**Errors**

- `400` — BadRequest (shared; see "Shared error responses")
- `401` — Unauthorized (shared; see "Shared error responses")
- `403` — PermissionDenied (shared; see "Shared error responses")
- `409` — Another focus area already has that name, in any letter case (`ALREADY_EXISTS`). It is also `IDEMPOTENCY_IN_PROGRESS` when another request with the same `Idempotency-Key` is still running: wait `Retry-After` seconds and retry with the same key.
- `422` — IdempotencyKeyReused (shared; see "Shared error responses")


<a id="op-patch-focus-areas-id"></a>
#### `PATCH /focus-areas/{id}` — Rename, describe, retire or restore a focus area

**Auth:** signed-in staff (`Authorization: Bearer`) · operationId `updateFocusArea`

> Needs the **`manage_focus_areas`** permission. Send at least one field. `description: null` (or `""`) clears it.
> **There is no delete.** Retire a focus area with `{ "active": false }`: it disappears from the public form and cannot be newly assigned, but people who already have it keep it and past submissions keep their category. `{ "active": true }` restores it.

**Parameters**

| Field | Type | Required | Notes |
|---|---|---|---|
| `id` | string (uuid) (path) | yes | The focus area id |

**Request body** (`application/json`, required)

| Field | Type | Required | Notes |
|---|---|---|---|
| `name` | string |  | length 2–100 |
| `description` | string or null |  | `null` or `""` clears it. length 0–500 |
| `active` | boolean |  | `false` retires it, `true` restores it |

**Response 200** — Updated.

| `data` field | Type | Required | Notes |
|---|---|---|---|
| `focus_area` | object | yes |  |
| `focus_area.id` | string (uuid) | yes |  |
| `focus_area.name` | string | yes | 2 to 100 characters, unique ignoring letter case |
| `focus_area.description` | string or null | yes | Shown publicly on the case-submission form |
| `focus_area.active` | boolean | yes | `false` = retired |
| `focus_area.created_at` | string (date-time) | yes |  |

**Errors**

- `400` — BadRequest (shared; see "Shared error responses")
- `401` — Unauthorized (shared; see "Shared error responses")
- `403` — PermissionDenied (shared; see "Shared error responses")
- `404` — NotFound (shared; see "Shared error responses")
- `409` — Another focus area already has that name (`ALREADY_EXISTS`).


### 29. `/community-members` — Community members

| | |
|---|---|
| Audience | **Staff**: signed in (`RequireAuth`) |
| Frame | Layout (sidebar + top bar) |
| Access | any signed-in staff member (the server decides which rows they see) |
| Sidebar | yes |
| Status | Placeholder. Not built yet. |
| Documentation | **Not in the backend documentation.**  |

### 30. `/intake-links` — Intake links

| | |
|---|---|
| Audience | **Staff**: signed in (`RequireAuth`) |
| Frame | Layout (sidebar + top bar) |
| Access | any signed-in staff member (the server decides which rows they see) |
| Sidebar | yes |
| Status | **Built** (2026-12-17). Browser-checked against a stand-in server that serves the OpenAPI document's own examples and checks every request against it; not yet run against the live server. See `docs/screen-audit.md`. |
| Documentation | **Not in the backend documentation.**  |

### 31. `/settings` — Settings

| | |
|---|---|
| Audience | **Staff**: signed in (`RequireAuth`) |
| Frame | Layout (sidebar + top bar) |
| Access | any signed-in staff member (the server decides which rows they see) |
| Sidebar | yes |
| Status | **Built** (2026-12-17). Browser-checked against a stand-in server that serves the OpenAPI document's own examples and checks every request against it; not yet run against the live server. See `docs/screen-audit.md`. |
| Documentation | **Not in the backend documentation.**  |

### 32. `/faq` — FAQ

| | |
|---|---|
| Audience | **Staff**: signed in (`RequireAuth`) |
| Frame | Layout (sidebar + top bar) |
| Access | any signed-in staff member (the server decides which rows they see) |
| Sidebar | yes |
| Status | Placeholder. Not built yet. |
| Documentation | **Not in the backend documentation.**  |

### 33. `/help` — Contact us / Help

| | |
|---|---|
| Audience | **Staff**: signed in (`RequireAuth`) |
| Frame | Layout (sidebar + top bar) |
| Access | any signed-in staff member (the server decides which rows they see) |
| Sidebar | yes |
| Status | Placeholder. Not built yet. |
| Documentation | **Not in the backend documentation.**  |

### 34. `/logout` — Log out

| | |
|---|---|
| Audience | **Staff**: signed in (`RequireAuth`) |
| Frame | Layout (sidebar + top bar) |
| Access | any signed-in staff member (the server decides which rows they see) |
| Sidebar | yes (footer) |
| Status | Working (the existing sign-out confirmation) |


**Actions and forms**

- Log out — `POST /auth/logout` · Ends this device's session and clears the cookie.

**Endpoints**


<a id="op-post-auth-logout"></a>
#### `POST /auth/logout` — Log out

**Auth:** signed-in staff (`Authorization: Bearer`) · operationId `logout`

> Ends this device's session and clears the cookie. **Always succeeds**, even if the token is expired or Supabase is down.
> Send the access token in `Authorization` if you still have it (optional). Must be JSON with the body `{}`.
> A token that was already issued keeps working until it expires, so keep access-token lifetimes short in the Supabase dashboard.

**Parameters**

| Field | Type | Required | Notes |
|---|---|---|---|
| `csd_refresh` | string (cookie) |  |  |

**Request body** (`application/json`, required)

Send `{}`: no fields (the API wants a JSON body on every POST).

**Response 200** — Logged out; the cookie is cleared.

| `data` field | Type | Required | Notes |
|---|---|---|---|
| `success` | `true` | yes |  |

**Errors**

- `400` — BadRequest (shared; see "Shared error responses")
- `429` — TooManyRequests (shared; see "Shared error responses")


## 5. Documented endpoints with no screen

Not behind any route:

- `GET /` — API information
- `GET /health` — Liveness check · Answers if the process is running.
- `GET /health/detailed` — Readiness check (includes the database) · Also checks the database.

## 6. Gaps and decisions

- **Routes with no endpoint in the documentation:** `/follow-ups`, `/community-members`, `/intake-links`, `/settings`, `/faq`, `/help`. They exist only because the app had them before; each is a product decision (keep, rename, remove).
- **`/follow-ups` vs `/tasks`:** the documentation has `GET /tasks` (and `GET /cases/{id}/tasks`), not follow-ups. `/tasks` is routed but not in the sidebar.
- **Path names the backend does not dictate:** only `/reset-password` and `/accept-invite` are named by it (the links in its emails). `/submit`, `/submit/status`, `/apply`, `/apply/status`, `/forgot-password` are this app's own names.
- **Hosting:** the server must answer every unknown path with `index.html`, or refreshing a deep link is a host 404.
