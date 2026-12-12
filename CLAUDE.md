# CaseDira

Case-management dashboard for community paralegals, built to keep working on weak or no signal. The git root only contains `casedira/` (the Vite app). **Run all npm commands from `casedira/`.**

## Commands

```bash
cd casedira
npm run dev       # Vite dev server (HMR)
npm run build     # tsc -b && vite build  (typecheck is part of the build)
npm run lint      # eslint .
npm test          # node --test tests/  (unit tests for the URL params core)
npm run preview   # serve the production build
```

`npm test` uses Node's built-in test runner and runs the `.ts` files directly (needs a Node with TypeScript type-stripping, 22.18+). It covers `src/url/params.ts` only; nothing else has tests yet. Verify changes with `npm run lint && npm run build && npm test`, and by running the app.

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
  App.tsx             <AppProvider> + <Routes>, generated from routes.ts
  routes.ts           THE list of pages (path, label, icon, page kind): sidebar, router and search all read it
  hooks/              useDocumentEvent (document listeners with fresh handlers)
  api.ts              API layer, types, CONFIG, mock data
  utils.ts            initials(), uid()
  state/
    AppContext.ts     context + useApp() hook
    AppProvider.tsx   all shared state (data, filters, drafts, offline queue, sync, toast)
    useCaseDrawer.ts  open case lives in the URL: ?case=NM-101 (built on src/url)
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
  component/          Layout, Sidebar, Topbar, CaseDrawer, Toast + shared bits (Button, Pill, Avatar, ProgressBar, EmptyState)
  pages/              Dashboard, Placeholder
  index.css           Tailwind import, design tokens, breakpoints, base layer (no component CSS)
```

- `Layout` renders the shell and an `<Outlet>`. `CaseDrawer` and `Toast` sit outside the page so they work on every route.
- **Adding or renaming a page is one entry in `src/routes.ts`**: the sidebar link, the route and the search-redirect list all derive from it. Never hard-code a path string elsewhere; use `PATHS.*`. `page: 'caseList'` renders `Dashboard` (`/`, `/cases` and `/follow-ups` share it on purpose); `'placeholder'` pages are stand-ins until the backend exists.
- "Overdue" is derived once, as `lateActions` in `useApp()`. The sidebar badge, the bell badge and the dashboard headline all read it. Don't re-filter `actions` or hard-code counts.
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
- Today only the case drawer (`?case=`) uses it. The dashboard filters (`cat`, `loc`, `q`) still live in `AppProvider`. Moving them to the URL changes behaviour (they are currently kept when you switch route), so it needs a decision first.

## Server state (Redux Toolkit + RTK Query)

`src/store/` is the new data layer, **but it has no endpoints yet and nothing in the UI uses it**. The app still runs on `AppProvider` + `src/api.ts` until the backend routes are decided and migrated. Don't fetch the same data through both.

- **Adding endpoints:** put them in `apiSlice.ts`, or in a feature file with `apiSlice.injectEndpoints({ endpoints: (build) => ({ ... }) })`. Add `tagTypes` there too. Use `useAppDispatch` / `useAppSelector` from `store/hooks.ts`, not the plain react-redux hooks.
- **Base URL:** `VITE_API_BASE` (default `/api/v1`). The refresh endpoint is `REFRESH_PATH` in `baseQuery.ts`, which is a **placeholder (`/auth/refresh`) until the backend contract is confirmed**.
- **Auth:** `auth` slice holds `accessToken` / `refreshToken` **in memory only** (no browser storage), so a page reload starts signed out. Login should dispatch `tokensReceived`. `loggedOut` clears the tokens **and** wipes the whole RTK Query cache (it holds other people's legal cases). Surviving a reload needs a backend-issued httpOnly refresh cookie, with a refresh call on startup. That isn't built, and `baseQuery.ts` currently sends the refresh token in the request body.
- **Re-auth invariants in `baseQuery.ts`.** These were tested by breaking them one at a time, so don't relax them:
  - Only ONE request may call the refresh endpoint (`async-mutex`). Concurrent 401s wait on the lock, then retry with the new token. A second refresh with a rotating refresh token can get the whole session revoked.
  - If the token already changed while a request was in flight, retry. Don't refresh again.
  - Only a definite rejection (400/401/403 from the refresh call) signs the user out. A network error, timeout or 5xx keeps the session, because field workers are offline a lot.
  - A 401 on a request that sent no token (e.g. wrong password at login) passes straight through, with no refresh and no logout.
- `refetchOnReconnect` follows the browser's `online` event. It does **not** know about the "Simulate offline" switch in the user menu.
- The offline write queue is separate and unchanged for now (see the next section). When migrating, it should become the retry layer in front of RTK Query mutations, not be replaced by it.

## Offline-first behaviour (the core design)

- **Mock vs real API:** `CONFIG.USE_MOCK` in `src/api.ts` is `true`. Set it to `false` and point `CONFIG.API_BASE` at the backend. Each method is `respond(live, mock, delay)`; add new endpoints the same way (and `post()` for POSTs) instead of repeating the mock/live branch. The expected endpoints are documented at the top of `api.ts`.
- **Queue (legacy, still on `localStorage`):** follow-ups written offline, or that fail to send, become ops in `localStorage` (`nm_queue_v1`). `sync()` posts pending ops to `POST /sync`. Ops the server rejects stay as `failed` ("Needs review") until the user retries or removes them. The server must treat an op `id` it has already applied as a no-op.
- **Cache (legacy, still on `localStorage`):** the last successful load is cached in `localStorage` (`nm_cache_v1`) and shown if the server is unreachable.
- **"Online"** means `net && navigator.onLine`. `net` is the "Simulate offline" switch in the user menu. Use `online` from `useApp()`, not `navigator.onLine`.
- `sync()` reads the queue from a ref (`queueRef`) so it sees writes made in the same tick. Update the queue only through `updateQueue`, never `setQueue` directly. Failed syncs retry with backoff, capped at 30s.

## Styling

All styling is Tailwind utilities in the JSX. **Do not add component classes (`.card`, `.btn`...) to `src/index.css`.** It only holds design tokens, two breakpoints and a small `@layer base`.

- **Tokens live in `src/index.css`:**
  - `@theme` holds the static tokens: `primary`, `primary-2`, the `font-sans` / `font-display` fonts, the `bg-hero` gradient and `animate-shimmer`.
  - The theme-aware colours are CSS variables on `:root` (with dark values), exposed through `@theme inline` as `canvas`, `surface`, `soft`, `line`, `ink`, `mute`, `brand`, `brand-soft`, `ok`/`warn`/`bad` and their `-soft` variants. Use them as `bg-surface`, `text-mute`, `border-line`, `text-brand`, and so on. They flip in dark mode automatically, so don't add `dark:` variants for them.
  - To change the palette, edit those values. Never hard-code hex in components, except deliberate one-offs such as the card art gradients.
- **Dark mode** follows `prefers-color-scheme`, unless `<html data-theme="light|dark">` forces it. That rule is a single custom `dark` variant in `index.css`: the palette is written once inside `@variant dark { ... }`, and `dark:` utilities use the same rule. Don't copy the palette into a second block.
- **Breakpoints** are desktop-first custom variants: `tablet:` (max 1100px) and `phone:` (max 860px). They are not Tailwind's default min-width `md:`/`lg:`.
- **Reusable pieces** are React components, not `@apply`: `Button` (variants `default`/`primary`/`accent`), `Pill`, `Avatar`, `ProgressBar`, `EmptyState`. Their `className` prop is only for layout add-ons such as margins. Don't use it to override a variant, because Tailwind has no class-merging helper here and the winner is decided by stylesheet order, not class order.
- **Active nav item:** styled with `aria-[current=page]:`. `NavLink` sets `aria-current` automatically, so don't replace it with plain links. Pressed category chips use `aria-pressed:`.
- Tailwind v4 buttons don't get a pointer cursor by default. A base rule in `index.css` adds it back.
- Tailwind silently ignores class names it doesn't recognise. When adding a custom utility or variant, check the built CSS (`npm run build`) actually contains it.
- The VS Code CSS linter reports `@theme` / `@custom-variant` as unknown. That's noise, and `.vscode/settings.json` (git-ignored) silences it.

## TypeScript and lint rules that bite

- `verbatimModuleSyntax`: type-only imports must use `import type` (or inline `type`).
- `erasableSyntaxOnly`: no `enum`, no `namespace`, no constructor parameter properties.
- `noUnusedLocals` / `noUnusedParameters` are errors, and they fail `npm run build`.
- `eslint-plugin-react-hooks` v7 is strict. It rejects calling `setState` synchronously in an effect body (see how `AppProvider` defers `sync` with `setTimeout`), and it flags impure calls during render. `react-refresh` wants component files to export only components.

## Notes

- The original vanilla-JS version of the app (`src/component/app.js`) was removed as a duplicate of the React app. It's still in git history (`git show 8b8c078:casedira/src/component/app.js`) if you need to compare behaviour.
- Production hosting needs a rewrite rule that serves `index.html` for unknown paths, so deep links like `/cases` survive a refresh. `npm run dev` already does this.
- `casedira/README.md` is still the default Vite template text.
