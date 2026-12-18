# The public website

Built 2026-12-18. The pages that anyone can open without signing in: the landing page, About, Features, How it works, Contact, Privacy policy, Terms, and the path form of the invitation link. Route-by-route index: [routes.md](routes.md). History and test results: [progress-log.md](progress-log.md).

**Everything below was verified in a real browser against a stand-in API built from the OpenAPI document, never against the live server.** Items marked "needs the owner" or "needs the backend" are not done.

## Routes

| Path | Page | Notes |
|---|---|---|
| `/` | Landing | Transparent-to-frosted sticky header; hero with the title, two actions and a drawn dashboard with two floating cards (sample data, labelled as such); a statement with four counted facts; three story rows (intake, case work, your team); the six feature cards; the five steps; the benefits; and a closing "How would you like to start?" section (`#get-started`). Open to everyone: signed-in staff see it too, with a Dashboard button in the header. |
| `/about` | About | What it is, what it does, purpose, mission and vision, principles. |
| `/features` | Features | Three groups (taking requests in, working a case, running the team), 14 feature cards. |
| `/how-it-works` | How it works | Five steps for a case, four steps for someone who wants to join. |
| `/contact` | Contact | Contact details (only if configured) and the message form. |
| `/privacy-policy` | Privacy policy | **Draft.** 12 sections, contents list. |
| `/terms` | Terms and conditions | **Draft.** 13 sections, contents list. |
| `/accept-invite/:token` | Invitation (path form) | A hand-off to the existing `/accept-invite` page, see below. |

The existing public forms (`/submit`, `/apply` and their status pages) and the signed-out 404 page now sit inside the same header and footer (`PublicLayout` wraps `SiteLayout`). The sign-in form and the password pages (`/login`, `/forgot-password`, `/reset-password`, `/accept-invite`) keep their own white card, unchanged.

## What moved

**The staff dashboard is now at `/dashboard`.** `/` used to be the dashboard; it is now the public landing page, as the brief asked. `PATHS.home` was renamed `PATHS.dashboard`; `/cases` still shows the same case list. Sign-in with nowhere to return to lands on `/dashboard`, the sidebar's Dashboard item and the 404 page's button point there, and an old shared link such as `/?case=<id>` or `/?page=2` is forwarded to `/dashboard` with the same query. Bookmarks to bare `/` now show the landing page; the header's Dashboard button is one click away.

## What is real and what is not

- **Navigation:** sticky header (stays at the top as you scroll, with the logo), desktop menu with the current page marked (`aria-current`), a mobile menu under 860px (button with `aria-expanded`, closes on Escape and on following a link), skip link, footer with every page.
- **"Get Started"** goes to `/#get-started` and scrolls there (from any page); **"Learn More"** goes to `/features`.
- **Copy** only describes what the app does today. There are no statistics, customer names, testimonials, certifications or "works offline" claims. The Mission, Vision and principles on `/about` were written for the product: **needs the owner's review**. The four large numbers on the home page are counted from the code (16 permissions, 6 case sections, 5 steps, a 7-day "due soon" window), so they describe how the product is built, not how many people use it.
- **Privacy and terms are drafts.** A banner says so while `LEGAL_REVIEWED` is `false` in `src/site/legal.ts`. **Needs a lawyer** to review and replace the text (and to say who the data controller is); then flip the flag. The public forms still send the consent version from `src/forms/publicConsent.ts` (`2026-12-v1`); once the real privacy notice exists they should link to `/privacy-policy` and carry its version.
- **Brand spelling** in copy is `CaseDira`.

## Visual design (2026-12-18)

The public site was redesigned after studying the presentation of beam.ai: how its header, hero, product window, floating cards, section rhythm and footer are composed. **Only the craft was taken; none of Beam's brand, colours, copy, figures, logos or layout is used.** CaseDira keeps its logo, its `#1f5066` palette (and the tints and shades of the same hue), Manrope headings and the dashboard's own theme.

| Beam does | CaseDira's version |
|---|---|
| A header that is clear over the hero and turns solid on scroll, nav centred, a ghost and a filled button | Same behaviour in the brand palette: clear over the wash, frosted glass with a hairline once the page moves; Sign in (outlined) and Get started (filled). The logo stays fixed at the top. |
| A pale tinted wash behind a huge two-line title | `bg-wash` built from `primary-light` and `primary`; title in `text-display` (up to 76px, tracked -0.04em, balanced over two lines) |
| A large rounded product window with a second panel and a figure card floating over its edge | `DashboardShowcase`: a hairline bezel, `shadow-window`, the dashboard drawn with real labels and rule-worked sample data, an "At a glance" card over the lower-left corner and a "Counted by fixed rules" card over the lower-right. Under 1100px the two cards become a row across the window's bottom edge; on a phone one card. |
| A pill label, a big title and a muted paragraph beside a soft stage holding floating white cards | `Eyebrow` + `text-story` titles + `Stages.tsx`: three drawn product moments (the public form and status check, a case file with its six sections, the permission switches), alternating sides |
| A large statement whose second half is muted, then figures | The statement on the home page, then four facts counted from the code |
| A grid of rounded tiles, quotes, customer logos | **Not used.** There are no customers, quotes or logos to show, and none were invented. The feature cards and benefits fill that place. |
| A dark gradient closing panel | The brand `bg-hero` gradient with a soft glow, holding the three real ways to start |
| An airy footer with a big logo and link columns | Same structure; every link is a real page |
| Email-capture bars, a newsletter, a demo request | **Not used.** The site has no endpoint for them. |

What the picture shows, and what it does not: the dashboard on the page is **drawn**, not a screenshot or a live embed, so it is crisp at every size and follows light and dark. Its numbers are counted from a sample caseload of 12 cases in `src/site/showcase.ts`, and its "why this case is flagged" sentences are produced by the dashboard's own rules (`buildAlerts()`), so they read exactly as they do after sign-in. It is labelled "Illustration of the dashboard. The cases and numbers are samples." It shows only the parts that are counted by rules: the real dashboard also has an "AI Assistant" card, but no AI service is connected, so the site shows no AI feature. The floating card says priorities are "never from AI", which is what the product's own card says.

Motion is small and optional: the hero and the picture rise in on load, lower blocks fade in once as they scroll into view (`Reveal`), buttons lift 1px on hover. Reduced motion switches all of it off, and no content depends on it.

Tokens added to `src/index.css` (all from the palette, none hard-coded): `text-display`, `text-title`, `text-story`, `text-headline`, `shadow-float`, `shadow-window`, `shadow-button`, `bg-wash`, `animate-rise`; a `data-display` heading tier (tracking -0.04em, an h1 at 600); and `body[data-frame="none"]`, which `SiteLayout` sets so the site runs full width while the staff shell keeps its grey frame. See CLAUDE.md, Styling.

## Contact form

There is **no contact or message endpoint** in the OpenAPI document, and the site has no organisation-details endpoint. Nothing was invented:

1. The form (name, email, subject, message) is validated in the browser by `src/site/contact.ts` (lengths, a plain email check, one-line subject, message 10 to 1000 characters). Errors are listed per field and the first is focused.
2. On a valid submit it builds a `mailto:` link to `VITE_CONTACT_EMAIL` and hands it to the visitor's email app. The page then says **"Nothing has been sent yet: press Send in your email app"**. It never says a message was sent, because the site cannot know.
3. If `VITE_CONTACT_EMAIL` is empty, the page says up front that sending is not switched on, shows no contact details, and a valid submit says **"Nothing was sent"** and keeps what was typed.
4. Phone and address rows appear only when `VITE_CONTACT_PHONE` / `VITE_CONTACT_ADDRESS` are set. All three are public build-time variables (set them on Vercel, then redeploy); `resolveSiteConfig` rejects an unsafe email (characters that could add `mailto:` parameters), a malformed phone number or an over-long address and reports it as a `[CaseDira config]` console message.

**Needs the backend:** a public contact endpoint (proposal, not in the documentation: `POST /public/contact` with `name`, `email`, `subject`, `message` and the Turnstile token like the other public forms, `Idempotency-Key`, rate limit, `201 { reference }`). When it exists, replace the `mailto:` hand-off in `ContactPage.tsx` with a service call and keep the validation and the honest wording.

## Invitation links

The backend's emailed link is `/accept-invite#token=…` and the existing page handles it end to end ([invitations.md](invitations.md)). The brief also asked for `/accept-invite/:token`:

- `AcceptInviteTokenPage` checks the token's shape (`isPlausibleInviteToken`) and then **replaces** the history entry with `/accept-invite#token=<token>`. The existing page reads the token, removes it from the address bar and calls `POST /auth/accept-invite`. A shape that cannot be a real token lands on `/accept-invite` without a token, where the page already says the link "is missing its token or is incomplete". Nothing is sent for it.
- States: **loading** is the form's "Activating..." button state; **success** is the move to `/login` with a note that the account is active; **invalid, used or expired** is one state, because the server answers all three with the same `400 INVALID_TOKEN`; **incomplete link** as above.
- **Security note:** a token in a URL *path* is sent to the web host and can appear in its access logs and in the browser's history before the app removes it. The fragment (`#token=`) is never sent to the host. Keep emailed links in the fragment form and treat the path form as a convenience. Never log or print the token.

**Needs the backend** (the brief's "invitation details, invited email, expired vs invalid" cannot be shown honestly without it): an endpoint that looks at a link without using it (proposal, not in the documentation: `GET /auth/invitations/{token}` returning `{ email, full_name, role, expires_at }` for a live token, `404` for unknown or used, `410` for expired). The page would call it on load, show the details and an expired state, and keep `POST /auth/accept-invite` for the action. Until then the page cannot say who is invited or tell expired from invalid, and does not pretend to.

## Required backend integration (summary)

| Need | Why | Status |
|---|---|---|
| Public contact endpoint | The form can only hand a prepared email to the visitor's email app | Not in the OpenAPI document |
| Invitation lookup endpoint | Invitation details, invited email and an "expired" state before the password is chosen | Not in the OpenAPI document |
| Organisation details (contact email, phone, address) | Today only `VITE_CONTACT_*` build variables | Not in the OpenAPI document |
| CORS allow-list | The deployed origin (and `http://localhost:5173` for local work) must be on the API's allowed-origins list | Owner action on the server |

## Owner decisions still open

1. Review the marketing copy, Mission and Vision.
2. Have a lawyer review the privacy policy and terms, then set `LEGAL_REVIEWED = true` and update `LEGAL_LAST_UPDATED`.
3. Provide the real contact email, phone and address and set the three variables on Vercel.
4. Decide whether `/` should stay the landing page for signed-in staff (current behaviour) or send them to `/dashboard`.
5. Decide whether the invitation emails should stay in the fragment form (recommended).

## How it was tested

- Unit tests (`npm test`): `tests/siteConfig.test.ts` (contact config), `tests/contact.test.ts` (form rules and the `mailto:` builder), `tests/showcase.test.ts` (the sample caseload: counts add up, flags come from the dashboard rules, dates never go stale), `tests/routes.test.ts` (the new routes, `PATHS.landing`/`PATHS.dashboard`, public param naming).
- Browser (throwaway Puppeteer probe, not committed, against the stand-in API): see the progress log for the counts. Covered: every route at 1280, 1000 and 390 px, direct access, refresh, one `h1` in Manrope, no sideways scroll, no console or network errors, every internal link, the sticky header after scrolling, active states, the mobile menu, `#get-started`, the contact form in both configurations, the legal contents links, the invitation hand-off (token off the address bar, exact token sent once, invalid and incomplete states, success to `/login`), signed-in `/` and the Dashboard button, the `/?case=` and `/?page=` forwarding, protected routes still redirecting when signed out and returning after sign-in, 404 signed in and out, and dark mode.
- Not tested: a real mail client opening (headless Chrome has none), the live server, a screen reader, Safari and Firefox.
