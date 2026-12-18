# CaseDira

Case-management dashboard for community paralegals, built to keep working on weak or no signal. The git root only contains `casedira/` (the Vite app). **Run all npm commands from `casedira/`.**

## Commands

```bash
cd casedira
npm run dev       # Vite dev server (HMR)
npm run build     # tsc -b && vite build  (typecheck is part of the build)
npm run lint      # eslint .
npm test          # node --test tests/  (unit tests for the pure modules)
npm run check:api # contract check of the live API (see "API layer")
npm run preview   # serve the production build
```

`npm test` uses Node's built-in test runner and runs the `.ts` files directly (needs a Node with TypeScript type-stripping, 22.18+). It covers the pure modules only: `src/url/params.ts`, `src/pagination.ts`, `src/permissions.ts`, `src/abilities.ts`, `src/permissionLabels.ts`, `src/format.ts`, `src/fragmentToken.ts`, `src/caseSignals.ts`, `src/ai/` (the conversation rules and the not-connected assistant), `src/forms/`, `src/site/` (the contact form's rules and the contact-details config), every service in `src/services/` (against a fake `fetch`: URL, method, query, body, idempotency key, parsing of the documented examples, error mapping), the route map's own invariants (`src/routes.ts`) and the whole of `src/http/` (the API client, errors, idempotency, files, config; driven with a fake `fetch`); components and hooks have no tests (the screens were run in a browser against a stand-in server built from the OpenAPI document: see `casedira/docs/screen-audit.md`). Verify changes with `npm run lint && npm run build && npm test`, and by running the app.

## Stack

React 19, TypeScript 6, Vite 8, `react-router-dom` v7, Tailwind CSS v4 (via the `@tailwindcss/vite` plugin), Redux Toolkit + RTK Query (`react-redux`), `async-mutex`. Also installed but not used yet: `motion` (import from `motion/react`) and `lucide-react`.

Tailwind v4 has no `tailwind.config.js` or PostCSS config. It is enabled by `tailwindcss()` in `vite.config.ts` plus `@import "tailwindcss";` at the top of `src/index.css`.

## No browser storage

**Do not use `localStorage` or `sessionStorage`, in any form** (`window.localStorage`, `globalThis.sessionStorage`...). ESLint enforces this (`no-restricted-globals` / `no-restricted-properties` in `eslint.config.js`). Keep state in memory (Redux / React), or in server-side or cookie-based sessions.

The only remaining use is the original offline queue and data cache in `src/state/AppProvider.tsx`. It is exempted by one clearly labelled block in `eslint.config.js`. **Remove that exemption when AppProvider is migrated.** What replaces the queue's persistence is an open decision: without any browser persistence, a follow-up written offline is lost if the tab closes or reloads.

## Architecture

```
src/
  main.tsx            BrowserRouter + StrictMode
  App.tsx             <AppProvider> + <Routes>, generated from routes.ts (see "Routing" below)
  routes.ts           THE route map: PUBLIC_ROUTES, STAFF_ROUTES (+ access, nav), CASE_SECTIONS. Router, sidebar and search read it
  permissions.ts      the 16 backend permission keys and can(person, access, params) (pure, unit-tested)
  abilities.ts        THE permission configuration: ~20 named abilities -> the access they need + the documented operations behind them; navState() (sidebar: enabled / disabled / hidden); mayEditCase / mayWriteOnCase (the two case rules); accessInWords() (pure, unit-tested). See "Roles and permissions" below
  fragmentToken.ts    reads the one-time #token= of emailed links (pure, unit-tested)
  format.ts           showing API values: formatDate (calendar dates never shift by timezone), formatDateTime, titleCase, todayIso/addDaysIso, personName, firstName (the greeting's first name; pure, tested)
  permissionLabels.ts plain-language names of the 16 permission keys (pure, tested)
  hooks/              useDocumentEvent; useDocumentTitle (the tab title of a public page); useResource (load by key, cancel stale, keep the old page); useAction (one write at a time, field errors); useCaseSignals (the card's four read-only requests); useAiChat (the Ask AI conversation)
  caseSignals.ts      what needs attention in a caseload and why, by FIXED RULES, not AI (pure, unit-tested); read by the dashboard's AI Assistant card
  ai/                 the seam for a FUTURE AI service: types.ts (AiAssistant), unavailable.ts (the "not connected" default), assistant.ts (the one place to plug a service in), chat.ts (conversation rules, pure)
  http/               THE API client + config + errors + idempotency + file transfer (see "API layer")
  services/           typed calls per resource, no React: a pure factory `<area>.ts` (tested with a fake client) + a singleton `<area>Api.ts`; pages import the singleton, never http/
  forms/              pure form rules and request-body builders: passwords, invitations, cases, parties, documents, tasks, staff, focus areas, the public forms (unit-tested)
  site/               the public website's content and rules, no React: navigation.ts (header/footer links, GET_STARTED), content.ts (feature, step, benefit and principle copy), legal.ts (privacy + terms DRAFTS, LEGAL_REVIEWED flag), contact.ts (contact-form rules + the mailto builder), showcase.ts (the sample caseload behind the landing page's dashboard picture, worked out by `caseSignals.ts`; unit-tested), resolveSiteConfig.ts / siteConfig.ts (VITE_CONTACT_* -> SITE; pure part unit-tested)
  api.ts              typed calls (cases, auth, focus areas...) on top of http/, and the backend-to-screen mapping
  utils.ts            initials(), uid()
  state/
    AppContext.ts     context + useApp() hook
    AppProvider.tsx   all shared state (data, filters, drafts, offline queue, sync, toast)
    useCaseDrawer.ts  open case lives in the URL: ?case=NM-101 (built on src/url)
    caseListParams.ts the case list page lives in the URL: ?page=2, plus PAGE_SIZE and MIN_SEARCH_LENGTH
    useCan.ts         useCan() -> can(abilityName | access, params) for the signed-in person
    useFragmentToken.ts  takes the #token= from the address bar and clears it
  pagination.ts       pure helpers for a server-cut page: pageItems, shownRange, lastPage (unit-tested)
  url/                URL query-string state engine (see "URL state" below)
    params.ts         pure core: codecs, defineParams, parse/apply (no React, unit-tested)
    useUrlParams.ts   the hooks: useUrlParams(schema), useUrlParam(schema, key)
    index.ts          import from '../url', not from the files
  store/              Redux Toolkit + RTK Query (see "Server state" below)
    store.ts          configureStore, RootState / AppDispatch
    apiSlice.ts       the one createApi (no endpoints yet)
    baseQuery.ts      fetchBaseQuery + token re-auth behind a mutex
    authSlice.ts      tokens (in memory only), tokensReceived / loggedOut
    hooks.ts          useAppDispatch / useAppSelector (typed)
  component/          Layouts (Layout, AuthLayout, PublicLayout, CaseLayout; `site/SiteLayout` is the public website's frame), BrandLogo, LinkButton, RouteGuards, Sidebar, Topbar, CaseDrawer, Toast + shared bits (Button, Pill, Avatar, ProgressBar, EmptyState, Pagination, PasswordField, InvitationList); `ai/` is the dashboard's AI Assistant card (card, attention list, glance, Ask AI dialog); `site/` is the public website's pieces (SiteHeader, SiteFooter, SiteLayout, SiteBlocks, Reveal, DashboardShowcase, Stages, LegalDocument)
  pages/              Dashboard, LoginPage, SignOutPage, AuthPages, AcceptInvitePage, InviteStaffPage, NotFound, Forbidden, Placeholder; and per area: public/ (submit, apply, status checks), public/site/ (the marketing site: HomePage, About, Features, HowItWorks, Contact, Privacy, Terms, AcceptInviteTokenPage), auth/ (forgot and reset password), cases/ (new case and the six case sections), staff/ (tasks, submissions, applications, team, focus areas, settings, intake links)
  index.css           Tailwind import, design tokens, breakpoints, base layer (no component CSS)
```

- `Layout` renders the shell and an `<Outlet>` (or `children`, for the 404 page). `CaseDrawer` and `Toast` sit outside the page so they work on every route.
- **Adding or renaming a page is one entry in `src/routes.ts`**: the sidebar link, the route and the search-redirect list all derive from it. Never hard-code a path string elsewhere; use `PATHS.*`. `page: 'caseList'` renders `Dashboard` (`/dashboard` and `/cases` share it on purpose; `/` is the public landing page); `'placeholder'` pages are stand-ins until the screen is built. See "Routing" below for the rest.
- "Overdue" is `overdueTasks` in `useApp()`: the count of my open tasks due before today, from `GET /tasks?assigned_to=me&status=open&due_to=<yesterday>&limit=1` (`pagination.total`; "today" is the browser's, the API never decides it). The sidebar "Tasks" badge and the bell read it. After changing a task call `refreshOverdue()`; after editing your own profile `refreshUser()`. Don't hard-code counts.
- To listen to `document` events in a component, use `useDocumentEvent` rather than hand-rolling add/removeEventListener effects.
- Components read shared state through `useApp()`. Add new shared state to `AppProvider`, not to ad-hoc module globals.

## URL state (`src/url`)

Anything that should survive a refresh or be shareable as a link (open case, filters, page, sort...) lives in the query string, and **all of it goes through `src/url`**. ESLint bans importing `useSearchParams` / `createSearchParams` from `react-router(-dom)` anywhere except `src/url/**`. Don't hand-parse `window.location.search` either.

```ts
// 1. Declare the params once, at module level. The name is just a label for error messages.
export const caseFilters = defineParams('caseFilters', {
  q: param.string(''),
  page: param.int(1, { min: 1, max: 1000, history: 'push' }),
  sort: param.oneOf(['new', 'old'], 'new'),
  mine: param.bool(false),
  tag: param.list<string>([], { max: 10 }),
})

// 2. Use it. `values` is typed and always valid.
const [{ q, page }, setFilters] = useUrlParams(caseFilters)
setFilters({ q: 'land', page: 1 })               // several keys at once
setFilters((prev) => ({ page: prev.page + 1 }))  // from the latest value
setFilters({ q: undefined })                     // back to default (removed from the URL)
```

- **The URL is untrusted input.** Parsing never throws: a missing, malformed, too long, out-of-range or non-allowed value becomes the param's default. Ints are clamped to `min`/`max`; strings have `maxLength` (200) and an optional `pattern`; lists are de-duplicated and capped. Give an id-like param a `pattern`.
- **Defaults are omitted from the URL**, so links stay short (`/cases` and `/cases?page=1` are the same state).
- **One schema owns each key.** `defineParams` throws if two schemas use the same key name. Redefining the same schema name is allowed (hot reload). Put a feature's schema next to the feature, and add a prefix to a key if it could collide.
- **Other params, the path and the `#hash` are never touched.** Setting is done on the live `window.location.search`, so several `set` calls in one event (even from different components and schemas) all land instead of overwriting each other.
- **Setting a value that changes nothing does not touch history.**
- **History mode is per param**: `history: 'replace'` (default; typing, toggles) or `'push'` (page, tabs: the Back button undoes it). A single `set` call that changes any `'push'` param pushes one entry, so it is one Back step. Separate `set` calls each decide on their own, so `replace`-mode ones in the same handler rewrite the current entry before a later `push`. To make several params one Back step, change them in **one** call. `set(patch, { replace })` overrides the choice.
- **Don't compare URL strings.** The same state can be written in different key orders (a single call always writes in schema order, separate calls in call order). Compare parsed values (`changedKeys`) or read the hook's values.
- `values` only gets a new identity when that schema's own params change, so it is safe in dependency arrays.
- **Router assumption:** the hook relies on `BrowserRouter` updating `window.location` synchronously. If the app moves to a data router (`createBrowserRouter`), re-check the same-tick batching first.
- **Tested how:** `tests/params.test.ts` covers the pure core. The hook's browser behaviour (batching, history, preservation, hostile URLs) was checked with a throwaway Puppeteer probe that was not committed, so there is no regression test for it yet. A change to `useUrlParams.ts` needs checking in a browser.
- Today the case drawer (`?case=`), the case list page (`?page=`) and every list screen use it; each screen's keys carry a prefix so schemas never collide (`sub_*`, `appl_*`, `staffPage`/`staffQ`/`staffRole`/`staffStatus`, `histPage`/`histAction`/`histTarget`/`histActor`, `task*`, `caseTask*`, `notesPage`/`notesKind`, `timelinePage`, `faView`). The dashboard filters (`cat`, `loc`, `q`) still live in `AppProvider`. Moving them to the URL changes behaviour (they are currently kept when you switch route), so it needs a decision first.

## AI Assistant card (`src/component/ai`, `src/ai`, `src/caseSignals.ts`)

Full write-up, the proposed contract and the data-protection decision: `casedira/docs/ai-assistant.md`. **There is no AI service and the OpenAPI document has no assistant/chat/summary/insight endpoint.** So:

- **Real, and NOT AI:** "Needs attention" (with the sentence for why each case is flagged) and "At a glance" come from `caseSignals.ts` over four read-only requests (`useCaseSignals`: `GET /cases` by priority and by deadline, `GET /tasks` late and due this week), independent of the case list's page, search and category. The card says they are counted by rules. Do not label them AI.
- **Not connected:** insights, per-case summaries and chat go through the `AiAssistant` interface (`src/ai/types.ts`). `src/ai/assistant.ts` exports the not-connected implementation; the card shows "AI service not connected", the Ask AI panel keeps its input off, and nothing is answered. **Never add canned, sample or placeholder AI text** (it would read as real). To connect a service, export a real `AiAssistant` from `assistant.ts`; nothing else changes. The connected paths have only ever run against a throwaway stand-in.
- **Privacy:** the browser may send a question and case ids, never case contents. Reply text is untrusted: plain text only (never HTML), tagged "AI-generated", case links only for real UUIDs. Sending case data to an AI provider is the organisation's data-protection decision, not the code's.
- The conversation lives in memory while the dashboard is open; no browser storage.

## Routing (`src/routes.ts`, `src/App.tsx`)

**The backend's OpenAPI document is the source of truth** for screens and permissions: `<api origin>/openapi.json` (Swagger UI at `/docs/`; the origin is the host of `API_BASE_URL`, from `src/http/config.ts`). Don't invent routes or permission keys: every route lists the documented endpoints it is built on in `api`, and an empty `api` means "not in the documentation" (those routes are flagged in the route map). `casedira/docs/routes.md` is a route-by-route reference built from that document (2026-12-16 snapshot: per route, who may open it, what the screen shows and does, and every endpoint's parameters, bodies, responses and errors); when the backend changes it is stale, and `routes.ts` and the live document win. The only frontend paths the backend itself names are `/reset-password` and `/accept-invite` (the links in its emails, token in the `#fragment`). Every other path is this app's own name for a documented workflow.

```
public    /login                        the sign-in form, draws its own frame (layout 'self')
          SiteLayout   /  /about  /features  /how-it-works  /contact  /privacy-policy  /terms   (the public website; open to everyone, signed in or not)
          AuthLayout   /forgot-password /reset-password /accept-invite /accept-invite/:token     (white card, like the sign-in form)
          PublicLayout /submit /submit/status /apply /apply/status         (the public forms; no login; the site header and footer around a narrow column)
staff     RequireAuth > Layout > RequireAccess(page)
          /dashboard  /cases  (the case list)   /tasks   /focus-areas   /intake-links   /settings   /logout
          /follow-ups               redirects to /tasks (the old name)
          /cases/new                create_cases + view_all_cases
          /cases/:caseId            nested CaseLayout, a tab per CASE_SECTIONS (overview, timeline, notes, parties, documents, tasks)
          /submissions[/:id]        view_case_submissions or manage_case_submissions
          /applications[/:id]       view_paralegal_applications or manage_paralegal_applications
          /staff  /staff/history    view_staff
          /staff/invite             onboard_paralegals or manage_supervisors
          /staff/:staffId           view_staff, or your own id
*         the 404 page: inside Layout when signed in, inside PublicLayout (the site frame) when not
```

- **Auth:** `RequireAuth` waits for `authLoading`, then sends a signed-out visitor to `/login` with `state.from`; `returnPathFrom()` takes them back to that page after sign-in (same-site paths only, never `/login` or `/logout`). A signed-in visit to `/login` goes to the dashboard.
- **Permissions:** what a person may do is the `permissions` object of `GET /auth/me`, **never the role or title** ("Director" is only a label). Only keys that are `true` count. Put `access: { all?, any?, orOwn? }` on the `StaffRoute`, taken from the ability table (`accessOf('openStaff')`, never typed out: see "Roles and permissions" below); the sidebar shows each item enabled, greyed with a tooltip, or not at all (`navState`), and `RequireAccess` shows the `Forbidden` page (not a redirect) for a typed URL. **This is a convenience: the server enforces the same rules.** An empty `all`/`any` list denies. Pages with no `access` are open to any signed-in staff because the server filters the rows (case list, tasks, case detail: "anyone who may see the case", otherwise 404).
- **URL ids are untrusted:** every `:param` is an id (UUID), checked by `paramsAreIds` in `RequireAccess` before the page renders; anything else is a 404 without calling the server. Name every param `...Id`.
- **Adding a screen:** add the path to `PATHS`, one entry to `PUBLIC_ROUTES` or `STAFF_ROUTES` (with `api`, `access`, `nav`), and, when the page is real, a `page` kind plus a case in `publicPage()` / `staffPage()` in `App.tsx`. `STAFF_ROUTES` order is the sidebar order. A route with `nav` appears in the sidebar for those whose `access` allows it.
- **Public website** (`/`, `/about`, `/features`, `/how-it-works`, `/contact`, `/privacy-policy`, `/terms`; layout `'site'`; full write-up and the API gaps: `casedira/docs/public-site.md`). **`/` is the public landing page for everyone, signed in or not; the staff dashboard lives at `/dashboard`** (`PATHS.dashboard`; `PATHS.landing` is `/`). An old shared link `/?case=...` or `/?page=...` is forwarded by `HomePage` to `/dashboard` with the same query. The sticky `SiteHeader` shows Dashboard instead of Sign in / Get started to signed-in staff. "Get Started" goes to `/#get-started` (the landing's "How would you like to start?" section), "Learn More" to `/features`. The landing page is: sticky header, hero (tinted wash, display title, the dashboard picture with two floating cards), a statement with four counted facts (read from `PERMISSIONS`, `CASE_SECTIONS`, `CASE_STEPS`, `SOON_DAYS`, so they cannot drift), three story rows with a drawn product moment each (`Stages.tsx`: real case sections and permission wording), the six feature cards, the five steps, the benefits, and the closing "How would you like to start?". Marketing copy lives in `src/site/content.ts`, only claims behaviour the app really has (no statistics, customers, certifications or offline claims) and is a draft for the owner to review. The privacy and terms pages are **drafts** (`LEGAL_REVIEWED = false` in `src/site/legal.ts` shows a banner; flip it only after a lawyer has reviewed the text). Brand spelling in copy is **CaseDira**.
- **Contact form:** the backend has no contact endpoint, so the form validates (`src/site/contact.ts`) and hands a prepared `mailto:` to the visitor's email app. It says "Nothing has been sent yet" and **never says "sent"**; with no contact email configured it says "Nothing was sent". Contact details come only from `VITE_CONTACT_EMAIL`, `VITE_CONTACT_PHONE`, `VITE_CONTACT_ADDRESS` (public, baked in at build time, validated by `resolveSiteConfig`); nothing is invented when they are empty. Set them on Vercel and redeploy.
- **`/accept-invite/:token`** is a hand-off, not a second implementation: `AcceptInviteTokenPage` checks `isPlausibleInviteToken`, then replaces the entry with `/accept-invite#token=<token>` so the one existing page reads the token, strips it from the address bar and calls `POST /auth/accept-invite`. A token in a *path* is seen once by the host and any access log, unlike the `#fragment` the backend emails use: keep emailed links as fragments. Invitation details, the invited email beforehand and "expired" vs "invalid" cannot be shown, because there is no endpoint that checks a link without using it (see `casedira/docs/public-site.md` for the proposed one).
- **Emailed links** (`/reset-password`, `/accept-invite`): `useFragmentToken()` keeps the token in memory and removes `#token=...` from the address bar. Never print or log the token. After a reset the person goes to `/login` with router state `{ passwordReset: true }` (read by `passwordResetFrom`).
- **The sign-in card is always white** (also in dark mode), so the pages inside `AuthLayout` use fixed `gray`/`primary` colours, like the form, not the theme tokens.
- **Invitations** (`/staff/invite`, `/accept-invite`): built end to end; the contract, the gaps and the manual test steps are in `casedira/docs/invitations.md`. Key facts: the backend creates and emails the token (never the frontend); `POST /auth/accept-invite` returns `{ email, message }` and signs **nobody** in, so the page sends the person to `/login` (router state `{ activated: email }`, read by `activatedEmailFrom`); one answer `400 INVALID_TOKEN` covers invalid, used and expired; there is no endpoint to check a link without using it; invites carry an `Idempotency-Key` (hold one per form, `keys.current(fingerprint)`).
- **Screens:** every documented screen is built (2026-12-17); the audit, per-screen endpoints and what is unverified are in `casedira/docs/screen-audit.md`. Still `placeholder` pages (no endpoint in the documentation, product decisions): `/community-members`, `/faq`, `/help`. `/intake-links` and `/settings` are built from documented data only. **Everything was verified against a stand-in server, not the live API.** The public forms send `consent.version` from `src/forms/publicConsent.ts` (`2026-12-v1`, an assumption: the firm must supply the real text and version). The new screens are online-only: they keep what was typed on failure but do not queue writes.
- **Writing a screen:** load with `useResource(key, signal => service.call(..., signal))`; write with `useAction`; hold ONE `createIdempotencyKeeper()` per create form; gate controls with `useCan()` by ability NAME (`can('createCase')`; add an ability to `src/abilities.ts` rather than typing permission keys in a component), and still handle 403/404 (the server decides); list screens keep page and filters in the URL via `src/url`, send `q` only from 2 characters, reset to page 1 in the same update and replace a page past the end; use `DataTable` (cards under 860px), `Field`, `PageHeader`, `LoadingState`/`ErrorState`.
- **Tested how:** `tests/permissions.test.ts`, `tests/fragmentToken.test.ts` and `tests/routes.test.ts` cover the pure parts and the route map's invariants (no duplicate path, only real permission keys, `orOwn` names a real param, open-redirect safety, the public website routes and the dashboard/landing split). The router itself (guards, return-to, refresh on every URL, 403/404 framing, sidebar filtering per permission set, active tabs, the sign-in flow) was checked with a throwaway Puppeteer probe against a stub backend, 133 checks, that was not committed: a change to `App.tsx`, `RouteGuards.tsx` or the layouts needs checking in a browser. The public website (every route at three widths, direct URL and refresh, header and footer links, sticky header, mobile menu, contact form, invite hand-off, the dashboard move and the signed-out guards) was checked the same way, 221 checks against the stand-in API (plus 42 for the site's headings, the full-bleed frame switching on and off, keyboard and reduced motion), also not committed.
- **Hosting:** the server must answer every unknown path with `index.html` (a rewrite rule; `casedira/vercel.json` has it, **not yet run on Vercel**, whose Root Directory must be `casedira`), or a refresh on `/cases/...` or an emailed `/accept-invite#token=...` link is a host 404 before the app can show its own.

## Roles and permissions (`src/abilities.ts`, `src/permissions.ts`)

Full write-up, the ability matrix per kind of person and the outstanding gaps: `casedira/docs/permissions.md`.

- **Only what the backend has:** two roles (`supervisor`, `paralegal`; `title` such as "Director" grants nothing) and the 16 permission keys of `GET /auth/me`. Authorization is the keys, never the role. Do not invent a role or a key.
- **One table.** `ABILITIES` in `src/abilities.ts` names every thing a person may do (`openStaff`, `createCase`, `triageSubmission`, `convertSubmission`, `reviewApplication`, `inviteApplicant`, `manageFocusAreas`, `assignCase`, `editEveryCase`, `hideDocument`...), each with the `access` it needs, a `kind` (view, create, edit, delete, approve, manage-users) and the documented operations that enforce it (a test checks the names, the keys and that a new permission is not left unreferenced). Routes (`routes.ts`), the sidebar and every page read it: `can('name')` in components (`useCan`), `accessOf('name')` in the route map. Never type `can({ all: [...] })` or `user.permissions.x` in a component.
- **Rules that need the case** live there too, pure: `mayEditCase(person, assigned)` (`PATCH /cases/{id}`: `edit_cases`, and every case with `view_all_cases` otherwise only an assigned one) and `mayWriteOnCase(person, assigned)` (notes, tasks, parties, documents: an assigned person, or `edit_cases` + `view_all_cases`). Hiding a document is stricter (`hideDocument`: supervisor only, even an assigned paralegal is refused). Subject-dependent staff rules (who may suspend or re-permission whom; the Director is protected) stay in `forms/staff.ts` `abilitiesOf`.
- **Sidebar** (`navState`): a person who holds what an item needs sees a link. Otherwise: an item whose `nav.area` is their own role (the four supervisor areas: Staff, Invite staff, Submissions, Applications, all marked `area: 'supervisor'` in `routes.ts`) is shown **greyed, not a link, with a tooltip** saying what it needs (`DisabledNavItem` in `Sidebar.tsx`: focusable, `aria-disabled`, described to screen readers, Escape closes the tooltip, drawn in a portal so the scrolling `<nav>` does not cut it off); for anyone else (a paralegal who was not granted it) it is **hidden**. Items with no `access` are for every signed-in person. *Which role an item is for is NOT in the backend's contract*: the four `area` marks are an assumption (see `docs/permissions.md`).
- **Not in the API, so not in the app:** no export of data, no firm-wide settings (`/settings` is the person's own read-only profile), no delete or approve permission (the only DELETE removes a party; approving a submission or an application is the `manage_*` permission). The paralegal default permission set is not documented (new paralegal = "the standard paralegal permissions").
- **Tested how:** `tests/abilities.test.ts` (the table, the route map reading it, the sidebar matrix per person, the two case rules). In a browser, against the stand-in server, 7 kinds of person (Director/full, Standard preset, limited supervisor, bare supervisor, paralegal, focus-area paralegal, paralegal granted submissions) x sidebar, tooltip, typed URLs, refresh, sign-in again, and the buttons on every case page assigned and not assigned: 288 + 195 checks, throwaway probes that were not committed. **Not run against the live API.**

## API layer (`src/http`)

All traffic to the backend goes through **one client**, `http` from `src/http` (import from `'../http'`, not from the files). Full contract, retry table and findings: `casedira/docs/api-foundation.md`. History and test results: `casedira/docs/progress-log.md`.

- **Config:** `src/http/config.ts` reads `VITE_API_BASE_URL` (default: the Railway server, `https://csd-server-production.up.railway.app/api/v1`) and `VITE_TURNSTILE_SITE_KEY`. Variables are **baked in at build time** (changing one on Vercel needs a redeploy) and are public: no secrets. `resolveConfig()` (pure, tested) reports mistakes (http in production, no `/api/v1` path, a path-only base without a host rewrite, the built-in Turnstile key in production) as `[CaseDira config]` console messages. See `.env.example`.
- **Use it:** `http.get('/cases', { query })`, `http.post(path, body)`, `.put`, `.patch`, `.delete`; they return the unwrapped `data`. `http.requestFull()` also gives the status and headers. Errors are always `ApiError` (`code`, `status`, `kind`, `details`, `retryAfterSeconds`; `message` is already fit to show); `fieldErrors(e)` gives `{ field: message }` for 400s.
- **What it does for you** (all from the OpenAPI document): JSON + `credentials: 'include'` (the refresh cookie) + bearer token from memory; `cache: 'no-store'` by default (personal data; pass `cache: 'default'` only for `GET /public/focus-areas`); a 30 s timeout; on `401 TOKEN_EXPIRED` ONE shared `POST /auth/refresh` and ONE retry; `Idempotency-Key` on the 16 documented POSTs; wait-and-retry on `409 IDEMPOTENCY_IN_PROGRESS`; one retry of a keyed request after a lost answer.
- **422 is NOT a form error in this API:** it is `IDEMPOTENCY_KEY_REUSED`. Validation is `400 VALIDATION_ERROR` with `details: [{ field, message }]`.
- **Duplicate-submit protection:** hold one key per form with `createIdempotencyKeeper()`, send `keys.current()` on every attempt (double click, retry, resubmit after a validation error), call `keys.done()` after SUCCESS. The server only remembers successes.
- **Files:** `declareFiles(profile, files)` checks the documented limits (profiles `submission`, `application`, `caseDocument`); then POST `.../uploads`, `uploadAll(tickets, blobs)` (PUT to the signed link: only `Content-Type`, no cookies, no token), then POST the register call with each `path` unchanged. Downloads: `getFileLink(http, '.../link')` then `openFileLink(url)`; links last 5 minutes, never store them.
- **The token** lives in the client's memory (`http.getToken/setToken`; `setAuthToken` in `api.ts` forwards). No browser storage. The session survives a reload only through the httpOnly refresh cookie (`restoreSession()` calls `http.refresh()`).
- **CORS:** the API answers only the websites on its allowed-origins list (`403 FORBIDDEN "Origin not allowed"` otherwise). A browser reports that as "no answer" (`NETWORK_ERROR`); the client logs a console hint. `http://localhost:5173` was NOT on the list when checked (2026-12-16): local dev against the real API needs the origin added on the server (or a dev proxy). The deployed site's origin must be on it too.
- **`npm run check:api`** checks a live API from a terminal (reachability, error contract, CORS per `--origin`, and with `--auth` + `CASEDIRA_EMAIL`/`CASEDIRA_PASSWORD` in the environment: no-store, cookie flags, refresh rotation, logout). Use `--base` to point it elsewhere.

## Pagination (the server owns it)

The backend pages `GET /cases` (`page`, `limit` in; `{ cases, pagination: { page, limit, total, total_pages } }` out, typed in `api.ts`). **The client follows it and never re-slices, re-filters or re-sorts a page**, or pages, totals and the overdue/urgent/safety counts go wrong.

- `AppProvider` fetches ONE page whenever the query changes: `page` (from the URL, `src/state/caseListParams.ts`), search `q` (debounced 300 ms), category (`cat` is a focus-area **id** or `'All'`, sent as `focus_area_id`), and `sort=priority`. `cases` in `useApp()` is that page as received; `pagination` is the server's paging. Changing `q` or `cat` goes back to page 1 in the same render (they use `startTransition` because the router applies its URL change in one). A page past the end (`?page=99`) is replaced with the real last page.
- `loading` is only the first load. Later page changes set `fetching`, keep the old page on screen (dimmed, `aria-busy`), and ignore replies that are no longer current.
- The stat cards, hero and safety banner read `overview` (whole-caseload totals), not the page. The server only reports counts through `pagination.total`, so `api.caseOverview()` makes 6 requests with `limit=1`, once per sign-in and on `refreshCases()`. If the backend adds a stats endpoint, replace it.
- The case drawer opens whenever `?case=` is set; it does not need the case to be on the current page.
- The category chips come from `GET /focus-areas?active=true`, documented as `{ focus_areas: [{ id, name, description, active, created_at }] }`; `getFocusAreas` keeps entries with a string `id` and `name`. Cases with no focus area have no chip.
- Search: the server's `q` has `minLength: 2` (shorter is a 400), so `MIN_SEARCH_LENGTH` (in `caseListParams.ts`) gates it: a 1-character search is not sent and the list stays unfiltered. `limit` is at most 100 (default 20); a page past the end is a 200 with an empty list and the real total.
- Use `<Pagination>` for any other server-paged list; it only needs `page`, `total_pages` and `onChange`.
- Tested how: `tests/pagination.test.ts` covers the pure helpers. The UI behaviour (paging, Back, refresh, bad `?page=`, debounce, drawer) was checked in a browser against a throwaway stub backend that was not committed, so there is no regression test for it yet.

## Server state (Redux Toolkit + RTK Query)

`src/store/` is the new data layer, **but it has no endpoints yet and nothing in the UI uses it**. The app still runs on `AppProvider` + `src/api.ts` until the backend routes are decided and migrated. Don't fetch the same data through both.

- **Adding endpoints:** put them in `apiSlice.ts`, or in a feature file with `apiSlice.injectEndpoints({ endpoints: (build) => ({ ... }) })`. Add `tagTypes` there too. Use `useAppDispatch` / `useAppSelector` from `store/hooks.ts`, not the plain react-redux hooks.
- **Base URL:** the same `API_BASE_URL` as everything else (`VITE_API_BASE_URL`, see "API layer"). `baseQuery.ts` now sends the cookie (`credentials: 'include'`), but its re-auth still **sends the refresh token in the request body, which is wrong for this backend**: the refresh token is an httpOnly cookie and `POST /auth/refresh` takes `{}`. Fix or replace it with `http.refresh()` when RTK Query is adopted (Session 2).
- **Auth:** `auth` slice holds `accessToken` / `refreshToken` **in memory only** (no browser storage), so a page reload starts signed out. Login should dispatch `tokensReceived`. `loggedOut` clears the tokens **and** wipes the whole RTK Query cache (it holds other people's legal cases). Surviving a reload needs a backend-issued httpOnly refresh cookie, with a refresh call on startup. That isn't built, and `baseQuery.ts` currently sends the refresh token in the request body.
- **Re-auth invariants in `baseQuery.ts`.** These were tested by breaking them one at a time, so don't relax them:
  - Only ONE request may call the refresh endpoint (`async-mutex`). Concurrent 401s wait on the lock, then retry with the new token. A second refresh with a rotating refresh token can get the whole session revoked.
  - If the token already changed while a request was in flight, retry. Don't refresh again.
  - Only a definite rejection (400/401/403 from the refresh call) signs the user out. A network error, timeout or 5xx keeps the session, because field workers are offline a lot.
  - A 401 on a request that sent no token (e.g. wrong password at login) passes straight through, with no refresh and no logout.
- `refetchOnReconnect` follows the browser's `online` event. It does **not** know about the "Simulate offline" switch in the user menu.
- The offline write queue is separate and unchanged for now (see the next section). When migrating, it should become the retry layer in front of RTK Query mutations, not be replaced by it.

## Offline-first behaviour (the core design)

- **There is no mock backend any more:** the app always calls the API (`VITE_USE_MOCK` does nothing; the config check says so). Add endpoints to `api.ts` with `get()` / `post()` (they are `http.*`).
- **Queue (legacy, still on `localStorage`):** follow-ups written offline, or that fail to send, become ops in `localStorage` (`nm_queue_v1`). `sync()` posts pending ops to `POST /sync`. Ops the server rejects stay as `failed` ("Needs review") until the user retries or removes them. The server must treat an op `id` it has already applied as a no-op.
- **Cache (legacy, still on `localStorage`):** the last successful load is cached in `localStorage` (`nm_cache_v1`) and shown if the server is unreachable.
- **"Online"** means `net && navigator.onLine`. `net` is the "Simulate offline" switch in the user menu. Use `online` from `useApp()`, not `navigator.onLine`.
- `sync()` reads the queue from a ref (`queueRef`) so it sees writes made in the same tick. Update the queue only through `updateQueue`, never `setQueue` directly. Failed syncs retry with backoff, capped at 30s.

## Styling

All styling is Tailwind utilities in the JSX. **Do not add component classes (`.card`, `.btn`...) to `src/index.css`.** It only holds design tokens, two breakpoints, a small `@layer base` and the heading typography block at the end of the file.

- **Tokens live in `src/index.css`:**
  - `@theme` holds the static tokens: the **brand palette** (`primary` `#1f5066`, `primary-2` hover, `primary-deep` gradient end, `primary-light` dark-mode tint), the `font-sans` (body) / `font-heading` (Manrope) / `font-display` (the CASEDIRA wordmark only) fonts, the `bg-hero` gradient and `animate-shimmer`. The palette is one block at the top of `index.css` and is the only place the brand colour is defined. All four shades share one hue and were checked for WCAG contrast (white on `primary` 8.8:1, on `primary-2` 6.7:1; `brand` on surface 8.8:1 light and dark). The hero gradient is built from these tokens, so it follows them.
  - **Headings are Manrope, everywhere.** One un-layered block at the end of `index.css` sets the family, weight and letter spacing of `h1`-`h6` and `[role=heading]`: `h1` 700, `h2` 600, `h3`-`h6` 500 (one opt-in exception: a heading marked `data-display`, see "The public website's visual system" below). It is deliberately outside any `@layer`, because an unlayered rule beats Tailwind's utilities: a heading that also carries `font-semibold` or `tracking-tight` still gets these values, so no heading can drift. Size, colour and spacing stay with each heading's own utilities (do not put font weight on a heading). A non-heading element styled as a heading (a form `legend` used as a card title) takes the `font-heading` utility instead. Body text stays Instrument Sans; the sidebar wordmark stays `font-display`. All three fonts come from one Google Fonts request in `index.html`.
  - **Re-branding** = edit those four values, plus the two copies CSS can't reach: the stroke colours in `public/favicon.svg` and `<meta name="theme-color">` in `index.html`. Nothing else should hold a brand hex: use `primary` / `brand` utilities. Don't reintroduce palette-named colours (`green-*`, `blue-*`, `gray-900`...) for brand UI.
  - **`brand` vs `primary`:** `text-brand` / `bg-brand-soft` / `border-brand` are theme-aware (in dark mode they become `primary-light` / a deep tint so they stay readable). `bg-primary` / `border-primary` / `ring-primary` are the fixed brand fill and always carry white text. On surfaces that are always white regardless of theme (the login and sign-out cards in `App.tsx`), use `primary`, not `brand`, or the accent would turn light-on-white in dark mode.
  - **Kept on purpose, not brand:** red (`bad`, `red-*`: safety, urgent, errors), the green online dot and `ok` tone (status), `warn`, and the neutrals (`ink`, `mute`, `line`, `soft`, `canvas`, `surface`). Known contrast gaps in those neutrals/semantics that predate the brand colour: `text-mute` (`#7a7f84`) is 4.0:1 on white, `text-gray-400` on the login footer is 2.6:1, and `text-red-700` is 2.8:1 on the dark surface.
  - The theme-aware colours are CSS variables on `:root` (with dark values), exposed through `@theme inline` as `canvas`, `surface`, `soft`, `line`, `ink`, `mute`, `brand`, `brand-soft`, `ok`/`warn`/`bad` and their `-soft` variants. Use them as `bg-surface`, `text-mute`, `border-line`, `text-brand`, and so on. They flip in dark mode automatically, so don't add `dark:` variants for them.
  - To change the palette, edit those values. Never hard-code hex in components, except deliberate one-offs such as the card art gradients.
- **The public website's visual system** (designed after studying beam.ai's presentation; nothing of its brand, colours or content is used). Everything is built from the palette above, in both themes. **Reuse these, do not hand-roll new shadows or sizes:**
  - Type: `text-display` (hero title), `text-title` (section titles), `text-story` (the home page's story titles), `text-headline` (inner-page titles). Each sets size and line height. Put **`data-display`** on the h1/h2 that uses one: the heading block then tracks it at -0.04em, and an h1 is 600 instead of 700 (large type needs it). That is the only exception to the heading weights, and it lives in `index.css`, not in components.
  - Surfaces: `shadow-float` (a card lifted off a surface), `shadow-window` (the product window), `shadow-button` (a filled brand button); `bg-wash` (the pale brand glow behind a hero, used with `dark:opacity-50`); `animate-rise` (the load-in; reduced motion switches it off). Body copy on the site is `text-ink/70` (the `mute` grey is 4.0:1, too faint for paragraphs).
  - **Full-bleed:** the staff shell frames the page in a grey canvas with a 20px margin. `SiteLayout` sets `data-frame="none"` on `<body>` while it is on screen (rule in `index.css`) and removes it on unmount, so the site runs edge to edge and the staff shell keeps its frame. The hero and `PageHero` pull up 72px (`-mt-[72px] pt-[72px]`) so the wash sits behind the transparent, sticky 72px header.
  - `Reveal` fades a block in once, the first time it scrolls into view. It is a finishing touch, never a gate: no `IntersectionObserver` or reduced motion = visible from the start. A full-page screenshot of the home page therefore shows the lower blocks blank until you scroll them into view.
  - **The dashboard picture** (`DashboardShowcase`) is drawn, not a screenshot: it uses the real sidebar labels and glyphs (`STAFF_ROUTES`) and the dashboard's own sentences and counts, worked out by `buildAlerts()` over a clearly labelled SAMPLE caseload (`src/site/showcase.ts`). It shows only what is counted by rules, never an AI feature (no AI service is connected). Never type a number into it: derive it.
- **Dark mode** follows `prefers-color-scheme`, unless `<html data-theme="light|dark">` forces it. That rule is a single custom `dark` variant in `index.css`: the palette is written once inside `@variant dark { ... }`, and `dark:` utilities use the same rule. Don't copy the palette into a second block.
- **Breakpoints** are desktop-first custom variants: `tablet:` (max 1100px) and `phone:` (max 860px). They are not Tailwind's default min-width `md:`/`lg:`.
- **Reusable pieces** are React components, not `@apply`: `Button` (variants `default`/`primary`; `primary` is the brand-colour fill with white text), `Pill`, `Avatar`, `ProgressBar`, `EmptyState`. Their `className` prop is only for layout add-ons such as margins. Don't use it to override a variant, because Tailwind has no class-merging helper here and the winner is decided by stylesheet order, not class order.
- **Sidebar shell:** `Sidebar` is a fixed-height `<aside>` (`sticky top-[34px]`, which is where it rests: 20px page margin + 14px shell padding, so it never drifts) that does NOT scroll. The logo block is `shrink-0`; only the `<nav aria-label="Main">` below it scrolls (`overflow-y-auto`, with `-m-1 p-1` so the 4px focus ring is not clipped). On phone the logo is hidden and the nav is the horizontal strip. Keep the logo outside the `<nav>`; the logo SVG and wordmark are not to be redrawn or resized. The page itself scrolls with the document; the sidebar stays.
- **Greeting:** the top bar says `Good morning|afternoon|evening, <first name>` (`firstName(user.full_name)`, which skips a leading title such as "Dr."). The full name stays in the user chip, the menu and Settings.
- **Disabled nav item** (a supervisor area the person's permissions leave out, `DisabledNavItem`): `text-mute opacity-60 cursor-not-allowed`, no hover fill, not a link; the tooltip is `bg-ink text-canvas shadow-float`. No new colour.
- **Active nav item:** styled with `aria-[current=page]:`. `NavLink` sets `aria-current` automatically, so don't replace it with plain links. Pressed category chips use `aria-pressed:`.
- Tailwind v4 buttons don't get a pointer cursor by default. A base rule in `index.css` adds it back.
- Tailwind silently ignores class names it doesn't recognise. When adding a custom utility or variant, check the built CSS (`npm run build`) actually contains it.
- The VS Code CSS linter reports `@theme` / `@custom-variant` as unknown. That's noise, and `.vscode/settings.json` (git-ignored) silences it.

## TypeScript and lint rules that bite

- `verbatimModuleSyntax`: type-only imports must use `import type` (or inline `type`).
- `erasableSyntaxOnly`: no `enum`, no `namespace`, no constructor parameter properties.
- `noUnusedLocals` / `noUnusedParameters` are errors, and they fail `npm run build`. A parameter that is unused on purpose (e.g. the stubbed legacy methods in `api.ts`) is prefixed with `_`; both TypeScript and ESLint accept that. An unused variable or helper still errors: delete it.
- `eslint-plugin-react-hooks` v7 is strict. It rejects calling `setState` synchronously in an effect body (see how `AppProvider` defers `sync` with `setTimeout`), and it flags impure calls during render. `react-refresh` wants component files to export only components.

## Notes

- The original vanilla-JS version of the app (`src/component/app.js`) was removed as a duplicate of the React app. It's still in git history (`git show 8b8c078:casedira/src/component/app.js`) if you need to compare behaviour.
- Production hosting needs a rewrite rule that serves `index.html` for unknown paths, so deep links like `/cases` survive a refresh (see "Routing"). `npm run dev` and `npm run preview` already do this.
- `casedira/README.md` is still the default Vite template text.
