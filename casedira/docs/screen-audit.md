# CaseDira: screen audit and build (2026-12-17)

What was asked: compare the frontend with the backend documentation and Swagger (`openapi.json`, 52 paths,
64 operations, unchanged since 2026-12-16), list the screens that were missing, build them with their
routes, UI and backend integration, complete the half-built ones, and check every route.

How to read the "verified" claims: **nothing here has been run against the real server.** Browsers are
refused by its CORS list from `localhost`, and the standing rule is not to create real invitations or
accounts. Every screen was run in a real browser (Chrome, desktop 1280, tablet 1000, phone 390) against a
stand-in server generated from the OpenAPI document: it serves each operation's own documented example and
**rejects/records any request that breaks the document** (unknown or out-of-range query parameters, bodies
that break the schema, ids that are not UUIDs, a missing `Idempotency-Key` on the 16 documented POSTs).
"Passed against the stand-in" is therefore a statement about the frontend's use of the documented contract,
not about the live server.

## 1. The audit (before)

| State | Screens |
|---|---|
| Working | `/login`, `/logout`, `/` and `/cases` (case list: search, focus-area chips, server paging, counts), the case drawer (`?case=`, read-only), `/accept-invite`, `/staff/invite`, the 403 and 404 pages, the route guards |
| Incomplete | Dashboard "New case" (a toast only), the top-bar bell (a toast only), the sidebar "Follow-ups" badge (counted a list that was never filled), `/follow-ups` (a copy of the case list; the backend's equivalent is `/tasks`), the case drawer (no way to the full case) |
| Missing (22) | `/forgot-password`, `/reset-password`, `/submit`, `/submit/status`, `/apply`, `/apply/status`, `/cases/new`, the six sections of `/cases/:caseId` (overview, timeline, notes, parties, documents, tasks), `/tasks`, `/submissions`, `/submissions/:id`, `/applications`, `/applications/:id`, `/staff`, `/staff/history`, `/staff/:staffId`, `/focus-areas` |
| No endpoint in the documentation | `/community-members`, `/intake-links`, `/settings`, `/faq`, `/help` |

## 2. The result (after)

**Every one of the 22 missing screens is built, the 5 incomplete items are fixed, and 2 of the 5
no-endpoint pages (Intake links, Settings) are built from documented data. 61 of the 64 documented
operations are used by a screen; the 3 that are not are `GET /`, `GET /health` and `GET /health/detailed`
(system probes; `npm run check:api` uses `/health`).**

### Public (no login)

| Route | Screen | Endpoints |
|---|---|---|
| `/forgot-password` | email form, always the same neutral confirmation, 429 wait message, Turnstile | `POST /auth/forgot-password` |
| `/reset-password` | new password from the emailed `#token` (cleared from the address bar), policy checklist, `INVALID_TOKEN` card, then sign-in with a "password changed" note | `POST /auth/reset-password` |
| `/submit` | the case-submission form with every documented field and limit, files (declare, upload, register; per-file state; retry only the failed ones), Turnstile, one idempotency key per call, receipt with reference and access code (shown once, never in a URL) | `GET /public/focus-areas`, `POST /public/submissions/uploads`, `PUT <signed link>`, `POST /public/submissions` |
| `/submit/status` | reference + access code check | `POST /public/submissions/status` |
| `/apply` | the paralegal application (referees, files with exactly one CV, declarations, up to 5 focus areas) | `GET /public/focus-areas`, `POST /public/applications/uploads`, `PUT`, `POST /public/applications` |
| `/apply/status` | check, and withdraw behind a confirmation | `POST /public/applications/status`, `POST /public/applications/withdraw` |

### Staff

| Route | Needs | Screen | Endpoints |
|---|---|---|---|
| `/cases/new` | `create_cases` + `view_all_cases` | opens a case (4 sections, conditional urgency/safety fields, idempotent) | `POST /cases` |
| `/cases/:caseId` (layout) | any staff (server: 404 if you may not see it) | header with stage/urgency/safety pills, six tabs, loads the case once and shares it | `GET /cases/{id}` |
| overview | edit: `edit_cases` + (`view_all_cases` or assigned); assign: `assign_cases` | every field of the case; edit form (changed fields only); stage panel with the documented moves; assignments editor; safety text hidden until clicked | `PATCH /cases/{id}`, `PUT /cases/{id}/assignments`, `GET /staff` |
| timeline | any | history in sentences (15 documented event types), paged | `GET /cases/{id}/timeline` |
| notes | add: assigned, or `edit_cases` + `view_all_cases` | list (paged, kind filter), add form; says notes cannot be edited or deleted | `GET`, `POST /cases/{id}/notes` |
| parties | same as notes | list, add, edit, remove (confirmation) | `GET`, `POST`, `PATCH`, `DELETE /cases/{id}/parties[/{partyId}]` |
| documents | same; hide needs both permissions | list, open (fresh 5-minute link on click), 3-step upload, hide with a reason | `GET /cases/{id}/documents`, `POST .../uploads`, `PUT <signed link>`, `POST .../documents`, `GET .../{docId}/link`, `POST .../{docId}/remove` |
| tasks | same | list with status tabs, add, change, done/reopen/cancel; overdue shown in words as well as colour | `GET`, `POST`, `PATCH /cases/{id}/tasks[/{taskId}]` |
| `/tasks` | any | five views (My open, Overdue, Next 7 days, All, Done) over real filters, all in the URL; "Mark done" | `GET /tasks`, `PATCH /cases/{id}/tasks/{taskId}` |
| `/follow-ups` | any | redirects to `/tasks` | none |
| `/submissions` | `view_` or `manage_case_submissions` | inbox: search, stage, conflict check, urgency, safety, focus area, order; paged; table or cards | `GET /submissions` |
| `/submissions/:id` | same; actions need `manage_case_submissions`; convert also `create_cases` | full submission, stage, conflict check, notes/message, file downloads, convert to a case (confirmation) | `GET`, `PATCH /submissions/{id}`, `GET .../files/{fileId}/link`, `POST .../convert` |
| `/applications`, `/applications/:id` | `view_` or `manage_paralegal_applications`; invite also `onboard_paralegals` | list; detail; stage and notes; invite an accepted applicant (confirmation says an email will be sent) | `GET /applications`, `GET`, `PATCH /applications/{id}`, `GET .../files/{fileId}/link`, `POST .../invite` |
| `/staff` | `view_staff` | team list: search, role, status, "waiting to activate", paged; Invite staff button | `GET /staff` |
| `/staff/history` | `view_staff` | audit trail, filters, paged | `GET /staff/history` |
| `/staff/:staffId` | `view_staff`, or your own id | details; edit name/title; suspend/reactivate; promote/demote; permission checklist and presets; focus areas; resend invitation; recent changes. Your own page: read-only, no management | `GET`, `PATCH /staff/{id}`, `PATCH .../status`, `.../permissions`, `.../role`, `GET`, `PUT .../focus-areas`, `POST .../resend-invite`, `GET /staff/history` |
| `/focus-areas` | list: any; change: `manage_focus_areas` | list (all/active/retired), create, edit, retire (confirmation), restore | `GET`, `POST /focus-areas`, `PATCH /focus-areas/{id}` |
| `/intake-links` | any | the four public form addresses, copy and open (no endpoint of its own) | none |
| `/settings` | any | your account and what you may do, from the profile the server returned; link to request a password-reset email | `GET /auth/me` (already loaded) |

### Completed items

- Dashboard "New case" is a link to `/cases/new`, shown only to people who may use it (no dead button).
- The bell links to `/tasks` and shows the number of **my open tasks due before today**; the sidebar "Tasks" badge is the same number. Both come from `GET /tasks?assigned_to=me&status=open&due_to=<yesterday>&limit=1` (`pagination.total`); "yesterday" is the browser's calendar date because the API never decides what today is. `lateActions` and the empty `actions` state are gone.
- The case drawer has an "Open full case" link.
- The sign-in page has a "Forgot your password?" link (without it `/forgot-password` could not be reached) and shows a "password changed" note after a reset.
- The user menu has a Settings entry. Editing your own name or title refreshes the top bar (`refreshUser`).

### Left as they were (decisions for the owner)

`/community-members`, `/faq`, `/help` have no endpoint and no data in the documentation. They remain the
original stand-ins in the sidebar. Nothing was invented for them.

## 3. Shared building blocks

`src/format.ts` (dates, times, names), `src/hooks/useResource.ts` (load with cancellation and "keep the old
page"), `src/hooks/useAction.ts` (one write at a time, field errors, double-click guard),
`src/component/form/` (`Field`, input styling), `src/component/feedback/StateViews.tsx` (loading, error with
retry, success), `src/component/DataTable.tsx` (table, or cards under 860px), `src/component/PageHeader.tsx`.
Services are pure factories in `src/services/<area>.ts` with a singleton in `<area>Api.ts`; pure form rules
are in `src/forms/`.

## 4. Verification

| Check | Result |
|---|---|
| `npm run lint` | clean |
| `npm run build` (`tsc -b && vite build`) | passes |
| `npm test` | **712 / 712** (182 before this work); every service is tested for URL, method, query, body, idempotency key (and its reuse after a lost answer), parsing of the documented examples, and error mapping |
| Every route loaded in Chrome at desktop, tablet and phone, signed in or out (35 routes x 3 widths = 105 loads, against the stand-in server built from the OpenAPI document) | no page or console errors, no failed API calls, no contract violations, no stand-in text, no sideways scroll, no `undefined`/`NaN` in text |
| Interactions in Chrome (stand-in): new case (validation, 500 then retry with the **same** idempotency key, success), notes, case task done (and the overdue badge re-read), parties form, document upload (declare, PUT with only `Content-Type`, register with the path unchanged, separate keys), file open, focus area create, staff search/role filter (1 character not sent), submission stage / conflict check / notes (only changed fields) / download, convert (success and a 409), application invite (confirmation, then POST with `assign_focus_areas`), staff suspend (confirmation first), public submit (validation, then POST, receipt, access code not in the URL), status checks, forgot password (neutral answer, 429), reset password (token cleared, weak password blocked, sign-in note) | all as expected |
| Permissions: `none`, `focus`, `submissions`, `staffview`, `invite` and own-profile personas | gated pages show the no-access page without asking the server; sidebar and buttons follow the permissions; the own profile opens without `view_staff` and has no management controls |
| Failures: a 500 forced on 14 data screens | each shows an error in words with "Try again", does not crash, and recovers when the server does; a 404 on a case shows "not found" |
| Regression probes from earlier sessions | pagination **40/40**, drawer **all pass**, invitation workflow **75/75**. The routing probe (132 checks, written before these screens) now reports 98/120: all 22 differences are deliberate (placeholders replaced by real pages, `/follow-ups` redirect, new sidebar entries, the case layout now loading its case). Superseded by the checks above; not re-baselined |
| Typography (same day): every `h1`-`h6` on every route in Chrome (37 page loads) | 180 headings, all Manrope: `h1` 700, `h2` 600, `h3`-`h6` 500; body text unchanged |

## 5. Remaining issues and what is NOT verified

1. **Nothing was run against the real backend.** The first live run needs the owner to allow the origin on
   Railway (CORS) and a test account. Expect to find small differences between the examples and real answers.
2. **Privacy notice (public forms).** The forms must send the server's current `consent.version`; no
   endpoint publishes it or the text. `src/forms/publicConsent.ts` uses `2026-12-v1` (the value in the
   document's sample data) and a short summary of what the form does. **The firm must supply the real notice
   text and version, or every public submission and application is answered 400.**
3. **Turnstile.** In headless Chrome the widget did not run, and the form showed its fallback message ("the
   security check could not run"). The real widget, its site key (`VITE_TURNSTILE_SITE_KEY`), and whether the
   server hashes `captcha_token` into the idempotency check (a retry with a new token could be answered 422;
   the form then drops the key and asks the person to press again) are untested.
4. **Offline.** The new screens are online-only: they do not queue writes (the old queue is still the
   `localStorage` exception, unchanged). A failed write keeps what the person typed and says so; a write is
   never lost silently, but it is not saved for later either. This is a real gap against the "weak or no
   signal" goal, and a decision for the owner (what replaces the queue's persistence).
5. **One bundle** (777 kB, 233 kB gzip). Not split on purpose: a lazily fetched screen would fail offline.
6. **Not built, by decision:** Community members, FAQ, Help (no endpoint). No case filter on `/tasks`
   (`case_id` exists; the case's own Tasks tab covers it). No way to pick any person for the history
   `actor`/`target` filters (no endpoint to list candidates other than `GET /staff`). Closing notes cannot
   be edited after a case is closed (no UI).
7. **Needs a person's eye:** pop-up blockers may stop "Open" and "Download" (Safari especially), because the
   tab opens after an asynchronous call; the screens say so. Keyboard and screen-reader use, the Turnstile
   widget on a 320px phone (clipped by about 12px), dark-mode contrast of the new screens and the
   honeypot field with password managers were not tested.
8. **Doc gaps:** `task_status_changed`, `task_rescheduled` and `task_assigned` timeline values are not
   described precisely, so those sentences are generic. A converted case may not be visible to the person who
   converted it (convert needs `create_cases`; reading a case needs access to it).
9. **Unchanged from before:** the case drawer still withholds safety details; `src/store/baseQuery.ts` still
   sends the refresh token in a body (flagged); `vercel.json` has not been run on Vercel; the untracked
   repo-root `package-lock.json`; the owner's unanswered question about "pagination on the login-related
   pages".
