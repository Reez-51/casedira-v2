# CaseDira progress log

Newest first. Plan and requirements: [implementation-plan.md](implementation-plan.md). Contract and findings: [api-foundation.md](api-foundation.md).

---

## Roles, permissions and the sidebar (2026-12-18)

**Verdict: access rules now live in one table and the sidebar, the routes and every page's buttons read it. Verified in a real browser, for seven kinds of person, against the stand-in API (not the live server). Nothing was invented; the gaps are listed in [permissions.md](permissions.md).**

- **Inspected first:** the backend has two roles (`supervisor`, `paralegal`) and 16 permission keys; authorization is the keys on `GET /auth/me`, never the role or title. The app already hid sidebar items and refused typed URLs, but about twenty screens each typed their own `can({ all: [...] })` and the sidebar could only show or hide.
- **Built:** `src/abilities.ts` (19 named abilities, each with the keys it needs, a kind, and the documented operations that enforce it; `navState`; `mayEditCase` and `mayWriteOnCase` for the two case rules; `accessInWords`). `useCan()` now takes an ability name. `routes.ts` takes every route's `access` from the table. All inline checks (Dashboard, invite, staff list and member, applications, submissions, focus areas, tasks, the five case pages) were replaced by names; behaviour is unchanged. `Forbidden` says what is needed in words and keys. The unused `describeAccess` was removed.
- **Sidebar:** a link when the person holds what the item needs; otherwise greyed, not a link, with a tooltip saying what it needs when the item is in their own role's area (Staff, Invite staff, Submissions, Applications: a supervisor whose custom permissions leave them out); otherwise not shown (a paralegal who was not granted them). Keyboard-focusable, described to screen readers, Escape closes the tooltip, works on the phone strip and in dark mode, no new colour.
- **Assumption to confirm:** the backend does not say which role an item is for. The four supervisor areas follow its wording ("supervisors usually have it, paralegals do not").
- **Reported gaps:** no export, no firm-wide settings, no delete or approve permission, the paralegal default permissions undocumented. See permissions.md.
- **Tests:** `npm run lint` clean; `npm run build` passes; `npm test` **795/795** (30 new in `tests/abilities.test.ts`: the table against the 16 keys, the route map reading it, the sidebar matrix per person, the two case rules). Browser: 288 checks on sidebar, tooltip (not clickable, Enter does nothing, on screen, Escape), typed URLs (refused pages ask the server for nothing), the dashboard button, refresh and signing in again, plus 195 on the buttons of every case page assigned and not assigned, focus areas, submissions, applications, invitations and tasks; 0 contract violations. Throwaway probes, not committed.
- **Not done / not verified:** the live server and a real paralegal account; a screen reader; Safari and Firefox.

---

## Public site redesign after a design reference (2026-12-18)

**Verdict: the landing page, header, footer and shared blocks were redesigned and verified in a real browser against the stand-in API (not the live server). Beam's craft was studied in a real browser (typography, spacing, header behaviour, the product window, floating cards, section rhythm) and translated; none of its brand, colours, copy, figures or layout was copied. Details: [public-site.md](public-site.md), "Visual design".**

- **Studied first:** beam.ai loaded in a headless browser; its h1 (about 66px, weight 500, line height about 1.02, tracking -0.04em), h2 (56px), 80px blurred header, 10px button radius with layered shadows, and its scroll-by-scroll layout were measured and screenshotted before any code was written.
- **Built:** a tinted hero wash behind a transparent sticky header that becomes frosted glass on scroll; an oversized balanced title (`text-display`, up to 76px); a drawn dashboard with two floating cards (`DashboardShowcase`); a muted-second-half statement with four facts counted from the code; three story rows with drawn product moments (`Stages.tsx`); refined feature cards, a five-step panel, benefits, a closing "How would you like to start?" section; a larger, airier footer. Inner pages inherit the new header, wash, eyebrow pills, display type and cards.
- **Honest by construction:** the dashboard's numbers and "why flagged" sentences are produced by the dashboard's own rules (`buildAlerts()`) over a labelled SAMPLE caseload (`src/site/showcase.ts`, unit-tested); the four large figures are read from `PERMISSIONS`, `CASE_SECTIONS`, `CASE_STEPS` and `SOON_DAYS`. No AI feature is shown (none is connected), no customers, quotes, logos or statistics were added, and Beam's email-capture bars were not copied (no endpoint).
- **Tokens added to `index.css`** (palette-derived, no hard-coded hex): `text-display/title/story/headline`, `shadow-float/window/button`, `bg-wash`, `animate-rise`, a `data-display` heading tier (tracking -0.04em, an h1 at 600), and `body[data-frame="none"]` so the site runs full width while the staff shell keeps its grey frame.
- **Files created:** `src/site/showcase.ts`, `tests/showcase.test.ts`, `src/component/site/DashboardShowcase.tsx`, `Stages.tsx`, `Reveal.tsx`. **Rewritten:** `src/pages/public/site/HomePage.tsx`, `SiteBlocks.tsx`, `SiteHeader.tsx`, `SiteFooter.tsx`. **Edited:** `SiteLayout.tsx`, `LinkButton.tsx`, `src/site/content.ts` (the three stories), `src/index.css`, `CLAUDE.md`, `docs/public-site.md`. **Removed:** `DashboardPreview.tsx` (replaced).
- **Found and fixed while testing:** the picture inherited the hero's centred text; a floating card hid the "Needs attention" label and another hid the bell and avatar; at tablet width a card sat over real content (cards now form a row across the window's edge under 1100px); "New case" wrapped on phones; a hero point wrapped with a misaligned tick; the muted half of the statement was 2.6:1 (now about 4:1); the two-action start cards were misaligned.
- **Tests:** `npm test`, `npm run lint` and `npm run build` are reported below; browser: public site 221/221, typography/frame/keyboard/reduced-motion 42/42, AI card 76/76, all routes at three widths clean, navigation and permissions flows ok, sidebar geometry identical to before; shell 51/52 (the miss is a probe comparing "Settings" with the link text "⚙ Settings").
- **Not done / not verified:** the live server; a screen reader; Safari and Firefox (the CSS uses `color-mix()`, `text-wrap: balance` and `backdrop-filter`); that the owner likes the look. A full-page screenshot of the home page shows lower blocks blank until they are scrolled into view (by design, see `Reveal`).
- **Observation, not changed:** the signed-in dashboard's banner reads "1 urgent case require attention" when there is exactly one (the picture on the site uses the grammatical form).

---

## Public website and public routes (2026-12-18)

**Verdict: all eight requested public routes are built with real content and verified in a real browser against the stand-in API (not the live server). Three things are honest limits, not finished features: the contact form cannot send (no endpoint), the invitation page cannot show details or tell expired from invalid (no lookup endpoint), and the privacy and terms pages are drafts. Details and the proposed endpoints: [public-site.md](public-site.md).**

- **Routes:** `/`, `/about`, `/features`, `/how-it-works`, `/contact`, `/privacy-policy`, `/terms` (layout `site`, new `SiteLayout`), and `/accept-invite/:token` (a hand-off to the existing `/accept-invite#token=` page). The public forms and the signed-out 404 now use the same header and footer. `/login` and the password pages are untouched.
- **Decision flagged to the owner:** `/` is now the public landing page, so the **staff dashboard moved to `/dashboard`** (`PATHS.home` became `PATHS.dashboard`). Old `/?case=` and `/?page=` links are forwarded. Sign-in, the sidebar, the 404 button and tests were updated.
- **Navigation:** sticky header with the logo, current-page marking, mobile menu at under 860px (Escape and link click close it), skip link, footer with every page. "Get Started" goes to `/#get-started`, "Learn More" to `/features`.
- **Contact:** validated form that hands a prepared `mailto:` to the visitor's email app and says nothing has been sent; contact details only from `VITE_CONTACT_EMAIL`/`PHONE`/`ADDRESS` (none invented).
- **Files created:** `src/site/` (`navigation.ts`, `content.ts`, `legal.ts`, `contact.ts`, `resolveSiteConfig.ts`, `siteConfig.ts`), `src/component/site/` (`SiteHeader`, `SiteFooter`, `SiteLayout`, `SiteBlocks`, `DashboardPreview`, `LegalDocument`), `src/component/BrandLogo.tsx`, `src/component/LinkButton.tsx`, `src/hooks/useDocumentTitle.ts`, `src/pages/public/site/` (8 pages), `tests/contact.test.ts`, `tests/siteConfig.test.ts`, `docs/public-site.md`. **Modified:** `src/routes.ts`, `src/App.tsx`, `src/component/PublicLayout.tsx`, `Sidebar.tsx` (logo markup moved into `BrandLogo`, geometry unchanged), `Topbar.tsx`, `NotFound.tsx`, `Forbidden.tsx`, `Placeholder.tsx`, `StaffMemberPage.tsx`, `tests/routes.test.ts`, `.env.example`, `CLAUDE.md`, `docs/routes.md`.
- **Tests:** `npm run lint` clean; `npm run build` passes; `npm test` **760/760** (742 before: new tests for the contact rules, the contact config and the route map).
- **Browser, 221 checks on the public site, all passing** (stand-in API from the OpenAPI document, 0 contract violations): every route at 1280, 1000 and 390 px renders with one `h1` in Manrope, no sideways scroll and no console or network errors; direct URL and refresh on each; every internal link opens a real page; header stays at the top after scrolling; current-page marking; mobile menu; `#get-started`; contact form (empty, invalid, valid, with and without contact details); legal contents links; invitation hand-off (token off the address bar, the exact token sent once, incomplete link, forced `400 INVALID_TOKEN`, success to `/login`); signed-in `/` and the Dashboard button; `/?case=` and `/?page=` forwarding; signed-out `/dashboard`, `/cases`, `/tasks`, `/staff`, `/settings`, `/submissions` still go to `/login` and sign-in returns to the page asked for; 404 signed in and out; dark mode.
- **Regression probes re-run against the new build** (old copies pointed at `/dashboard`): AI card 76/76; shell and greeting 51/52 (the one miss is the probe comparing "Settings" with the link's text "⚙ Settings"; `/settings` is the only current item); every route at three widths clean; headings 216 in 37 pages all Manrope; navigation flow and permissions flow all ok; sidebar geometry identical to before the logo refactor.
- **Found and fixed during testing:** copy said "Casedira"; the project's spelling is "CaseDira" (also in the legal drafts).
- **Not done / not verified:** the live server; a real mail client opening (headless Chrome has none); the invitation lookup and contact endpoints (do not exist); a lawyer's review of the legal pages and the owner's review of the marketing copy and Mission/Vision; a screen reader; Safari and Firefox; Vercel (the existing catch-all rewrite in `vercel.json` covers the new paths but has not run there).

---

## Dashboard greeting and fixed sidebar logo (2026-12-17)

**Verdict: both changes done and verified in a real browser against the stand-in server (not the live API).**

- **Greeting:** the top bar now says "Good afternoon, ThankGod" for "ThankGod Sunday". It reads `user.full_name` from the signed-in profile (`GET /auth/me`) through a new pure helper `firstName()` in `src/format.ts` (first word; a leading title such as "Dr." or "Barr" is skipped; no name falls back to "Staff member" as before). The time-based wording is unchanged. The full name is untouched in the user chip, the menu, the avatar initials and Settings (checked).
- **Sidebar:** the whole `<aside>` used to be the scroll container, so the logo scrolled away with the menu, and the last items (Settings, FAQ, Help, Log out) sat below the fold at 900px high. Now the logo block is fixed and only a `<nav aria-label="Main">` scrolls. The logo SVG and wordmark are byte-for-byte the same markup; width, padding, colours, radius and item sizes are the same (geometry compared before and after at desktop, tablet, a 520px-high window and phone: identical). One deliberate tweak: the sticky offset is `top-[34px]` instead of `top-5` (20px), so the sidebar no longer drifts up 14px when scrolling starts.
- **Files:** `src/component/Sidebar.tsx`, `src/component/Topbar.tsx`, `src/format.ts`, `tests/format.test.ts` (4 new tests), `CLAUDE.md`, this log.
- **Tests:** `npm run lint` clean; `npm run build` passes; `npm test` **742/742**. Browser, 52 checks: greeting for 7 hours (0, 9, 11, 12, 17, 18, 23) and 4 name shapes; full name still in chip, initials and Settings; the page scrolled 1, 14, 300 and 900px with the logo and wordmark not moving a pixel; the nav scrolling alone in a 520px-high window and reaching "Log out"; focus ring has room; the nav scroll position survives a route change; the same shell on 6 other authenticated routes; tablet (260px, no sideways scroll); phone (unchanged strip). Regression: all routes at 3 widths clean, navigation 37 ok, permissions 71 ok.
- **Not changed, by design:** on phones the logo stays hidden and the sidebar stays a horizontal strip at the top of the page (the existing design); it is not sticky there.
- **Not done:** the real server; a person's keyboard and screen-reader pass.

---

## AI Assistant card on the dashboard (2026-12-17)

**Verdict: the card is built and verified in a real browser against a stand-in server generated from the OpenAPI document (0 contract violations). The priorities and counts are real data worked out by fixed rules, NOT AI. Insights, case summaries and chat are built but NOT CONNECTED: there is no AI service or endpoint, so the app shows "AI service not connected" and produces no AI text. The connected paths were exercised only against a throwaway stand-in assistant; they have never run against a real service. Nothing was run against the real server.** Write-up, proposed contract and the data-protection decision for the owner: [ai-assistant.md](ai-assistant.md).

### Files created

| File | Purpose |
|---|---|
| `casedira/src/caseSignals.ts` | the rules: what needs attention and why, next deadline, closed share, date windows (pure; "not AI") |
| `casedira/src/ai/types.ts`, `unavailable.ts`, `assistant.ts`, `chat.ts` | the AI seam: the `AiAssistant` interface, the "not connected" implementation, the ONE place a service is plugged in, and the conversation rules (pure) |
| `casedira/src/hooks/useCaseSignals.ts`, `useAiChat.ts` | the four read-only requests behind the card; the conversation state |
| `casedira/src/component/ai/AiAssistantCard.tsx`, `AttentionList.tsx`, `Glance.tsx`, `AskAiDialog.tsx`, `AiMark.tsx` | the card, its two panels, the Ask AI modal, the icon / status pill / "AI-generated" tag |
| `casedira/tests/caseSignals.test.ts`, `aiChat.test.ts` | 26 unit tests |
| `casedira/docs/ai-assistant.md` | what is real and what is not, the proposal, privacy, verification |

### Files modified

`casedira/src/pages/Dashboard.tsx` (one line: the card, under the hero); `casedira/src/api.ts` (`casesPage` takes an optional abort signal); `CLAUDE.md`; this log; `implementation-plan.md`.

### Endpoints used (all documented, all read-only)

`GET /cases` twice (open, `sort=priority` and `sort=deadline`, `limit=20`) and `GET /tasks` twice (mine, open: late, and due today through +6; `limit=50`). No new endpoint, none invented. Independent of the case list's page, search and category.

### Tests and results

- `npm run lint` clean; `npm run build` passes; `npm test` **738/738** (712 before).
- Browser, 76 checks: order and every reason sentence, the four requests' query strings, glance numbers, case opens from an alert, the not-connected panel (modal, Escape, focus returns, no input, no suggestions), deep links to `/tasks`, desktop/tablet/phone without sideways scroll, dark mode, Manrope, empty, forced 500 and Try again, offline, a no-permission persona, and (stand-in assistant only) Summarise, Insights, chat, retry, plain-text rendering, link filtering. Paging, searching and category changes do not refetch the card. Regression: all routes at 3 widths clean; navigation and permission probes pass (two lines failed only because my probe glued the sidebar badge digit onto "Tasks"; fixed in a copy and re-run).
- Found while testing: a malformed server reply showed a raw JavaScript error sentence in the card; the card now says "The server sent something this screen could not read."

### Outstanding

- No AI service, so insights, summaries and chat show nothing real. The owner must decide whether case data may go to an AI provider at all (data protection), then a backend route must exist (a proposal is in `ai-assistant.md`).
- The card adds 4 requests to each dashboard load (the page already makes about 8): if that matters on weak signal, a backend stats or attention endpoint would replace them.
- A keyboard and screen-reader pass by a person; the real server (CORS) are not done.

---

## Screens build: every missing screen (2026-12-17)

**Verdict: all 22 missing screens built, 5 incomplete items fixed, 2 of 5 no-endpoint pages built from documented data; verified in a real browser against a stand-in server generated from the OpenAPI document (with contract checks); NOT run against the real server.** Full audit, per-screen endpoints and the list of what is unverified: [screen-audit.md](screen-audit.md).

- **How it was done:** shared groundwork first (`format.ts`, `useResource`, `useAction`, `Field`, `DataTable`, `PageHeader`, state views; a page kind per route in `routes.ts`; `/follow-ups` redirect; the real overdue count), then five agents built disjoint areas in parallel (public portal and password pages; submissions and applications; case page shell, overview, timeline, notes, new case; parties, documents, tasks; staff, history, member page, focus areas). Intake links, Settings and the dead-control fixes were done by hand.
- **Endpoints:** 61 of 64 documented operations are used by a screen (not used: `GET /`, `/health`, `/health/detailed`).
- **Tests:** `npm run lint` clean; `npm run build` passes; `npm test` **712/712** (182 before); browser: 35 routes at 3 widths, interaction flows (cases, documents, staff, submissions, applications, public forms) and permission personas, 14 forced-500 screens, regression probes pagination 40/40, drawer pass, invitation 75/75, routing 98/120 (22 deliberate differences, listed in the audit).
- **Typography (same day, owner request):** every heading is Manrope (`h1` 700, `h2` 600, `h3`-`h6` 500) through one un-layered block in `index.css`; 180 headings checked on every route. Body text, colours, layouts untouched. The sidebar wordmark keeps its logo font.
- **Found while testing:** nothing that needed a code fix beyond the above, except the staff member page not refreshing the top bar after a self-edit (fixed: `refreshUser`).
- **Open (also in the audit):** privacy-notice text and version for the public forms (`src/forms/publicConsent.ts`); Turnstile and the live server untested; new screens are online-only (no offline write queue); decisions for Community members, FAQ and Help.

---

## Invitation workflow: invite, accept, sign in (2026-12-16; pulled forward from Sessions 2 and 8)

**Verdict: built and verified in a browser against a local model of the documented contract, and against the real server only for rejected input. The real chain (a delivered email, a real acceptance, the first real sign-in) is NOT tested, and cannot work from a browser until the API's CORS list allows the app's origin.** Write-up and manual test steps: [invitations.md](invitations.md).

### Files created

| File | Purpose |
|---|---|
| `casedira/src/pages/AcceptInvitePage.tsx` | `/accept-invite`: password form for the invited person |
| `casedira/src/pages/InviteStaffPage.tsx` | `/staff/invite`: invite a paralegal or a supervisor |
| `casedira/src/component/InvitationList.tsx` | "Waiting to activate" list and the Resend button |
| `casedira/src/component/PasswordField.tsx` | password input with show/hide, and the rules checklist |
| `casedira/src/services/invitations.ts`, `index.ts` | the calls to the backend for this workflow (first of the proposed `services/`) |
| `casedira/src/forms/password.ts`, `invite.ts` | password rules, invite validation, token plausibility (pure) |
| `casedira/tests/invite.test.ts`, `invitations.test.ts` | 46 unit tests |
| `casedira/vercel.json` | single-page-app fallback, so an emailed deep link is not a host 404 |
| `casedira/docs/invitations.md` | the workflow, the contract answers, the gaps, the manual test plan |

### Files modified

| File | Change |
|---|---|
| `casedira/src/routes.ts` | page kinds `acceptInvite`, `inviteStaff`; `/staff/invite` gets a sidebar item and its full `api` list; `activatedEmailFrom()` |
| `casedira/src/App.tsx` | renders the two pages |
| `casedira/src/pages/LoginPage.tsx` | **additive only**: after activation, a "your account is active" note, the email filled in, focus on the password. The form and the sign-in logic are unchanged |
| `casedira/src/pages/AuthPages.tsx` | `CardPage` exported for reuse |
| `casedira/src/state/useFragmentToken.ts` | a newer token in the `#fragment` replaces the held one (found by a test: see below) |
| `casedira/src/component/Sidebar.tsx` | an item is not also "active" when another item owns the page (`Staff` vs `Invite staff`) |
| `casedira/src/http/idempotency.ts` | the key keeper takes an optional fingerprint: same request, same key; edited request, new key |
| `casedira/scripts/check-api.mjs` | two live checks of `POST /auth/accept-invite` (rejected input only) |
| `casedira/docs/routes.md`, `implementation-plan.md`, `CLAUDE.md` | status and structure |

### Routes

Added: none (both paths were in the map). Changed from placeholder to built: `/accept-invite` (public), `/staff/invite` (`onboard_paralegals` or `manage_supervisors`; now in the sidebar for those who may open it).

### API endpoints integrated

`POST /staff/paralegals`, `POST /staff/supervisors`, `POST /staff/{id}/resend-invite`, `GET /staff` (`status=active`, paged; rows with `activated: false`), `POST /auth/accept-invite`; the existing `POST /auth/login`, `GET /auth/me`, `POST /auth/refresh`, `GET /focus-areas?active=true` (for the focus-area choices).

### Invitation email workflow

Entirely the backend's: it creates the account and the token, and emails `<frontend address>/accept-invite#token=…`. The frontend never creates or stores a token; it reads it once from the `#fragment`, removes it from the address bar and sends it once in the body of `POST /auth/accept-invite`. **Not documented, so not verified:** which frontend address the backend puts in the link, and how long a link lives.

### Authentication behaviour after acceptance

The API returns `200 { email, message }` and **no session**. So the person is sent to `/login` with the email filled in and a note, and signs in normally; the login answer carries their permissions. If a staff member is signed in in that browser, activating another account leaves their session alone and they are offered "Sign out and sign in".

### Tests

| Test | Result |
|---|---|
| `npm run lint` | clean |
| `npm run build` | passes; the new Tailwind classes were confirmed present in the built CSS |
| `npm test` | **182 / 182 pass** (135 before; +47) |
| Browser, the whole workflow against a local stub that models the OpenAPI contract (one-time tokens, a mailbox, expiry, `Idempotency-Key` replay and 422, permission 403s, login only after activation) | **75 / 75** |
| Same browser regression of what I touched: routing and login 132 / 132 (one fewer check than before: `/staff/invite` is no longer a placeholder, which had its own "refresh" check), pagination 40 / 40, case drawer all passed | pass |
| `npm run check:api` against the **live** API | 10 passed, 1 failed (CORS for `http://localhost:5173`, as before), 2 skipped. New and passing: `POST /auth/accept-invite {}` is `400 VALIDATION_ERROR` on `token` and `new_password`; an unknown token is `400 INVALID_TOKEN` |
| Screenshots of the pages on desktop and a 390 px phone | looked right (one flaw found and fixed: two sidebar items highlighted) |

The 14 tests you listed:

| # | Test | Result |
|---|---|---|
| 1 | Supervisor invites a paralegal | passed (stub) |
| 2 | Supervisor invites a supervisor | passed (stub) |
| 3 | Invitation created | passed (stub) |
| 4 | Email delivered in the configured environment | **not tested** (needs the real backend and a mailbox); the stub only records the email it would send |
| 5 | Link opens CaseDira | passed (stub, in a browser with no staff session) |
| 6 | Acceptance page loads | passed |
| 7 | Valid password submitted | passed |
| 8 | Backend accepts | passed (stub); live: only rejection paths |
| 9 | User can log in | passed (stub) |
| 10 | Correct staff information and permissions | passed (stub); a paralegal gets no invite access; the real permissions are the server's |
| 11 | Expired invitation rejected | passed (stub); the real expiry is undocumented and **not tested** |
| 12 | Invalid invitation rejected | passed (stub **and live**: unknown token gives `400 INVALID_TOKEN`) |
| 13 | Used invitation rejected | passed (stub); live **not tested** |
| 14 | Resend works | passed (stub), including the already-activated `409` |

Also passed in the browser (stub): a weak password and a mismatched confirmation are stopped without a request; a password only the server refuses shows the server's text; `429` keeps the form; a triple click on Send sends one request and one email; a double submit on Accept sends one request; an existing email shows a clear message; an undelivered email shows a Resend button; an onboarder without `view_staff`/`manage_paralegal_focus` sees the reduced form; a plain paralegal gets the no-access page; the token and the passwords never appeared in any requested URL or console line.

### Found and fixed while testing

1. **A re-sent link pasted into the same tab was ignored.** Changing only the `#fragment` is not a page load, so the page kept the old token and the "invalid" state. `useFragmentToken` now takes a newer token, and the rejection is remembered per token.
2. After a resend answered `409`, the row vanished together with its explanation. The explanation now stays as a notice.
3. Two sidebar items were highlighted on `/staff/invite`.
4. A lint error in my own new test (a number literal that loses precision).

### Outstanding issues

1. **CORS (owner, on Railway):** until the production origin (and `http://localhost:5173` for development) is allowed, no browser can reach the API, so the invitation pages cannot work against the real server.
2. **The link address (owner, on Railway):** confirm the backend's frontend-URL setting points at the deployed app, not `localhost` or the documentation's `https://app.example.com`. Not visible from here.
3. **Real end-to-end test** with a supervisor account and a mailbox you control: steps in invitations.md section 6. Not done: no real invitation was sent.
4. **Undocumented:** the token lifetime; whether a rejected password consumes the token (the page assumes not); whether a resend cancels the older link.
5. **`vercel.json` is untested on Vercel** (Root Directory must be `casedira`).
6. Test accounts created by real invitations cannot be deleted through the API (only suspended).
7. The two screens are checked in a browser by a throwaway probe that is not committed, so only the pure modules have regression tests.
8. Still open from before: the Vercel log, the login-pages pagination question, `package-lock.json` at the repository root.

### Is it complete?

The workflow is **built end to end and every step is connected to the real API paths**, but I cannot call it complete: the steps that depend on the real server (delivery, a real acceptance, the first real sign-in, expiry) are untested, and one of them is currently blocked by the server's CORS list. Everything I could run without sending real invitations passed.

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
