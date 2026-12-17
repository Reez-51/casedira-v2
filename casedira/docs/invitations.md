# Staff invitations: from invite to first sign-in

How a supervisor invites someone, how that person activates the account, and how they sign in. Everything below is from the backend's OpenAPI document (checked 2026-12-16, unchanged) unless it says "not documented". Test results: [progress-log.md](progress-log.md).

## 1. What the backend does (the contract)

| Question | Answer | Where |
|---|---|---|
| How is an invitation created? | `POST /staff/paralegals` (needs `onboard_paralegals`; also `manage_paralegal_focus` when `focus_area_ids` is not empty) or `POST /staff/supervisors` (needs `manage_supervisors`). The backend **creates the account** and emails a one-time activation link. "If anything else fails, nothing is left behind." | both operations |
| What does the inviter provide? | Paralegal: `full_name` (2-255), `email` (valid, at most 254), optional `focus_area_ids` (at most 20 UUIDs). Supervisor: `full_name`, `email`, `title` (2-100, a label only), optional `preset` = `supervisor_standard` (default) or `supervisor_full`. | request schemas |
| What comes back? | `201 { user, email_sent }`. `email_sent: false` means the account exists but the email failed: use resend. | response schema |
| Who makes the token, and how is it delivered? | **The backend**, and only by email. "The supervisor never sees it." The frontend neither creates nor stores tokens. The token's format is not documented beyond "a one-time token, 16 to 512 characters". | `acceptInvite` |
| What is the link? | `<frontend>/accept-invite#token=<token>`. The token is in the `#fragment`, so it never reaches a server log or a Referer header. | `acceptInvite` |
| Which frontend address goes in the link? | **Not documented**, and no request field sets it. The backend chooses it (almost certainly a setting on the Railway deployment). See section 4. | (absent) |
| What does the invited person provide? | Only a password (and the token). Name, email and role come from the invitation. | `POST /auth/accept-invite` |
| Password rules | 12-128 characters with an uppercase letter, a lowercase letter, a number and a symbol. The same rules as resetting a password. "Symbol" is not defined. | `TokenPasswordRequest` |
| How long does the link last? | "It works once and expires after a limited time". **The duration is not documented.** | `acceptInvite` |
| How does the backend validate it? | It looks the token up when `POST /auth/accept-invite` is called. There is **no endpoint to check a link without using it.** An unknown, used or expired token is one answer: `400 INVALID_TOKEN` ("This link is invalid or has expired. Please request a new one."). A bad field is `400 VALIDATION_ERROR` with `details`. | `acceptInvite` |
| What does success return? | `200 { email, message }`. **No session:** no access token, no cookie. "They then log in normally." | `acceptInvite` |
| Resending | `POST /staff/{id}/resend-invite` (no body): a fresh link for someone who has not activated. Needs `onboard_paralegals` for a paralegal, `manage_supervisors` for a supervisor. `409` if they already activated (they can use "Forgot password") or the account is suspended. "A re-sent invitation link works here too." | `resendInvite` |
| Invitation status | `GET /staff` and `GET /staff/{id}` carry `activated`: `false` = invited, no password yet; `null` = could not be checked. Needs `view_staff`. | `StaffMember` |
| Limits | 30 invitations per hour per signed-in person (`429 RATE_LIMIT_EXCEEDED` with `Retry-After`). | invite operations |
| Duplicates | An email that already has an account: `409 ALREADY_EXISTS`. The three invite POSTs accept `Idempotency-Key`: a retry with the same key returns the original answer (`Idempotent-Replayed: true`) instead of inviting twice. | invite operations |

Sign-in after activation is the ordinary `POST /auth/login`, which returns the `user` with its `permissions`; `GET /auth/me` and `POST /auth/refresh` are unchanged.

## 2. What the frontend does

```
Supervisor                      Backend                         Invited person
 /staff/invite
   fill form ── POST /staff/paralegals|supervisors ──▶ creates the account, makes the token
   (Idempotency-Key)                                   emails  <frontend>/accept-invite#token=…  ──▶ mailbox
   ◀── 201 { user, email_sent }
   "Waiting to activate" ── GET /staff (activated:false)
   "Resend invitation"   ── POST /staff/{id}/resend-invite ──▶ new token, new email
                                                                       opens the link
                                                       /accept-invite#token=…  (public page)
                                                       token read once, removed from the address bar
                                                       password + confirm, rules checklist
                                       POST /auth/accept-invite { token, new_password }
                                      ◀── 200 { email, message }   (no session)
                                                       redirect to /login (email filled in, "account is active")
                                       POST /auth/login ──▶ 200 { access_token, user + permissions }
```

| Piece | File |
|---|---|
| Routes (`/accept-invite` public; `/staff/invite` needs `onboard_paralegals` or `manage_supervisors`) | `src/routes.ts`, `src/App.tsx` |
| Accept page | `src/pages/AcceptInvitePage.tsx` |
| Invite page (paralegal and supervisor forms, success states) | `src/pages/InviteStaffPage.tsx` |
| "Waiting to activate" list and Resend button | `src/component/InvitationList.tsx` |
| Password field (show/hide) and rules checklist | `src/component/PasswordField.tsx` |
| Calls to the backend (no React; the only code that knows these URLs) | `src/services/invitations.ts` (`invitationsApi` from `src/services`) |
| Password rules, invite validation, token plausibility | `src/forms/password.ts`, `src/forms/invite.ts` |
| Sign-in page: "your account is active" note and pre-filled email (additive; the form is unchanged) | `src/pages/LoginPage.tsx`, `activatedEmailFrom` in `src/routes.ts` |
| Token capture and clearing (now also accepts a later, newer token) | `src/state/useFragmentToken.ts` |
| Sidebar: "Invite staff" link, and it no longer lights up "Staff" as well | `src/component/Sidebar.tsx` |
| SPA fallback so a deep emailed link is not a host 404 | `vercel.json` |

### Behaviour worth knowing

- **Nothing is invented.** Field names, limits and permissions are the documented ones. The forms only show what the signed-in person's permissions allow (paralegal form for `onboard_paralegals`, supervisor form for `manage_supervisors`, focus areas for `manage_paralegal_focus`, the waiting list for `view_staff`). The server still decides, and its refusal is shown.
- **No duplicate invitations.** The send button is disabled while a request is running *and* guarded by a flag that is immediate (a triple click in one tick sends one request). Each invitation carries one `Idempotency-Key`; a retry after a lost answer reuses it, and editing the form before retrying gets a new key (the same key with a different body would be `422`). A second invite for an existing email shows "already has an account... resend from the list".
- **Invitation status.** After sending: "Invitation sent" or, when `email_sent` is false, a warning with a Resend button. The list "Waiting to activate" is the server's own (`activated: false`). Without `view_staff` the API refuses the list, so the page lists the invitations sent during that visit instead.
- **The accept page never guesses.** A missing or impossible token (not 16-512 characters) is "missing its token or incomplete" with no request. Otherwise the server judges; "invalid, already used or expired" is one message because the API gives one answer. A weak password shows the server's own words on the field and the link stays usable (assuming the server checks the password before consuming the token: see section 5).
- **Success does not sign anyone in** (the API does not). They go to `/login`, email filled in, with a note. If a staff member happens to be signed in in that browser, the page says so, activating another account does not touch their session, and they are offered "Sign out and sign in".
- **A re-sent link pasted into the same tab** (only the `#fragment` differs, so the browser does not reload the page) is picked up; the earlier "invalid" state does not stick.
- **Secrets.** The token is read once from the fragment, held in memory, sent once in the request body, never put in a URL, a log or storage, and never shown. The password is cleared after the answer and never logged. `accept-invite` is public (no bearer token is sent), is never retried automatically (the token works once) and has no `Idempotency-Key` (it is not one of the 16 keyed operations).

## 3. Passwords and permissions of the new account

The invited person gets what the backend gives their role: a paralegal "the standard paralegal permissions" (the invite answer shows `view_focus_cases`), a supervisor the permissions of the chosen preset. The app reads them from the login answer's `permissions` (only keys that are `true`), never from the role or title. A person can never grant more than they hold: the server answers `403 FORBIDDEN`.

## 4. The email, and what only you can check

The backend sends the email. From the frontend's side three things must be true for a link to work, and I **could not verify any of them** (they need the server's settings, a real invitation and a mailbox):

1. **The link's address.** The backend decides which website address goes into `…/accept-invite#token=…`. It must be the address the app is deployed at (the Vercel domain), not `localhost` and not a placeholder such as `https://app.example.com` (the documentation's example). Look for a frontend/app URL setting on the Railway service.
2. **CORS.** The accept page calls the API from the browser. The API refuses every origin that is not on its allowed list (it refused `http://localhost:5173` and every other origin I tried, 2026-12-16). Add the production origin, and `http://localhost:5173` for development, on Railway, or the accept page can only say "We can't reach the server".
3. **The host serves the page.** `vercel.json` (added) rewrites every unknown path to `index.html`, so opening `/accept-invite` directly from an email works. This was **not run on Vercel**; the Vercel project must use Root Directory `casedira`.

## 5. Not documented, so assumed or left to the server

- **The token lifetime.** The page does not say a number. It cannot tell "expired" from "used".
- **Whether a rejected password consumes the token.** The page assumes the password is validated first, so the person can correct it. The live server could not be tested (that needs a real invitation). Section 6 has the steps to see it. If it does consume the token, the person sees "This invitation can't be used" and a supervisor resends.
- **Whether a re-sent invitation cancels the earlier link.** Not stated; the app does not depend on it.
- **Casing of the email.** The invite sends the email trimmed, as typed. Sign-in "trims and lower-cases" the email, and the accept answer returns the account's `email`, which is what the sign-in form is pre-filled with.

## 6. Testing it for real (needs you)

I did not send any invitation to the real backend: it needs a supervisor account and a mailbox, and the instructions were not to send real invitations without authorization. To test the whole chain once the CORS origin is added:

1. `npm run dev`, sign in as a supervisor with `onboard_paralegals`, open **Invite staff**.
2. Invite a **mailbox you control** (a test address). Expect "Invitation sent" and the person under "Waiting to activate". In the email, check the link is `https://<your site>/accept-invite#token=…`.
3. Open the link. Check the address bar loses the `#token=…`. Try a weak password (stopped on the page), then a valid one (e.g. `my-Own-passw0rd-2026!`).
4. You land on the sign-in page with the email filled in. Sign in; check the name and the sidebar match a paralegal.
5. Open the same email link again: expect "This invitation can't be used".
6. Invite a second test address, **do not** open it, click **Resend invitation**; expect a second email; the new link works.
7. For expiry: wait out the (undocumented) lifetime on a test invitation and open it.
8. `npm run check:api -- --origin https://<your site>` reports whether the origin is allowed.

Please do not use real staff addresses for tests: each invitation creates a real account that stays until someone removes it (the API has no delete; suspending is `PATCH /staff/{id}/status`).
