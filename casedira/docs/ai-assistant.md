# AI Assistant card (dashboard)

Built 2026-12-17. **No AI service exists**: the backend's OpenAPI document has no assistant, chat, summary or insight endpoint (checked: 52 paths, 64 operations). So the card is split in two, and says so on screen.

## What is real today (not AI)

"Needs attention" and "At a glance" are worked out in the browser from the signed-in person's own cases and tasks, by fixed rules (`src/caseSignals.ts`, pure, 17 unit tests). Nothing is generated, guessed or sent anywhere. The card's footer says "counted from your own cases by fixed rules; they are not written by AI".

| Shown | Rule (all from documented fields) |
|---|---|
| Safety concern flagged | `safety_concern` is true |
| Marked urgent | `is_urgent` is true |
| Deadline passed N days ago / is today / tomorrow / in N days (within 7 days) | `deadline_date` against today |
| Overdue task / Task due in N days | the person's own open tasks (`assigned_to=me`) against today |
| Cases closed X of Y | `closed` / `total` of the caseload counts |
| Overdue tasks, Due in 7 days | `pagination.total` of two `GET /tasks` calls |
| Next case deadline | nearest `deadline_date` today or later among open cases |

Each flagged case lists **every** rule that applies, as plain sentences ("explain why flagged"); the most pressing come first (safety, then urgent, then a passed deadline, an overdue task, a close deadline). Five are shown; the card says how many more are flagged and that the caseload below is already ordered by priority.

**Four read-only requests**, independent of the case list's page, search and category (checked: paging, searching and switching category do not refetch the card):

| Request | Why |
|---|---|
| `GET /cases?status=open&sort=priority&limit=20` | safety, then urgent first |
| `GET /cases?status=open&sort=deadline&limit=20` | passed and nearest deadlines first |
| `GET /tasks?assigned_to=me&status=open&sort=due&limit=50&due_to=<yesterday>` | late tasks (+ exact total) |
| `GET /tasks?assigned_to=me&status=open&sort=due&limit=50&due_from=<today>&due_to=<today+6>` | this week's tasks (+ exact total) |

"Today" is the browser's calendar date; the API never decides it. Offline, the card says so and sends nothing. The data is not cached (no browser storage).

## What is NOT connected (needs an AI service)

Insights, per-case summaries and answers to questions. The UI for all three is built and sits behind one interface, `AiAssistant` (`src/ai/types.ts`); `src/ai/assistant.ts` exports the "not connected" implementation (`unavailable.ts`: every call rejects, nothing is invented). With it:

- the status pill says **AI service not connected**;
- **Ask AI** opens the panel, which says it is not connected, keeps the question box and Send off, and sends nothing;
- there are no Summarise buttons, no Insights section and no sample answers anywhere.

When an `AiAssistant` with `connected: true` is exported instead: the pill says connected; each alert row gets **Summarise**; an **Insights** section loads `insights()`; the panel offers three suggested questions (they fill the box, the person presses Send), sends with Enter (Shift+Enter is a new line), shows "Thinking…", errors with **Try again**, **Clear conversation**, and case links in answers that open the case drawer. Everything the AI wrote is tagged **AI-generated**, rendered as plain text (never HTML), and case ids in a reply are only linked if they are real UUIDs (at most 5). The conversation is kept in memory while the dashboard is open and nowhere else.

## Proposed contract for a future service (a PROPOSAL, not an existing API)

Same envelope, auth and error rules as the rest of the API; all routes would sit under the CaseDira backend so the browser only ever talks to it:

```
POST /assistant/ask            { question, history: [{ role, text }] }  ->  { text, cases?: [{ id, reference }] }
POST /cases/{caseId}/summary   {}                                       ->  { caseId, text }
GET  /assistant/insights                                                ->  { insights: [{ id, title, text, cases? }] }
```

- **The browser sends a question and case ids, never case contents.** The server looks the case up itself with the signed-in person's permissions, so the AI can never see what the person may not.
- Writes are not needed. `POST /assistant/ask` would not need an `Idempotency-Key` unless it has side effects.
- To connect: write an `AiAssistant` over the `http` client (token, errors and timeouts like every other call), export it from `src/ai/assistant.ts`, add the routes to `routes.md`, and unit-test it with a fake `fetch` like the services in `src/services/`.

## Decision for the owner: data protection

These are legal matters and some involve safety. Whether case data may go to an external AI provider at all (consent, retention, where it is processed, whether it may train a model, what is logged) is a data-protection decision for the organisation. Nothing in this change sends case data anywhere.

## How it was verified (and what was not)

- `npm run lint`, `npm run build` clean; `npm test` 738/738 (26 new: `tests/caseSignals.test.ts`, `tests/aiChat.test.ts`).
- Browser (Chrome, against the stand-in server generated from the OpenAPI document, with contract checks: 0 violations): 76 checks: ordering and every reason sentence, the four requests and their query strings, glance numbers, opening a case from an alert, the not-connected panel (modal, Escape, focus returns to the button, box and Send off, no suggestions), the Tasks deep links, desktop / tablet / phone without sideways scroll, dark mode, Manrope headings, empty, forced-500 with Try again, offline, a persona with no permissions.
- The **connected** paths (Summarise, Insights, chat, retry, plain-text rendering, link filtering) were exercised only against a throwaway stand-in assistant in a scratch build that is not in the repo. They have **never run against a real AI service**, because there is none.
- Not done: nothing here ran against the real server (CORS: the API refuses browser origins that are not on its list); a screen-reader and keyboard pass by a person; the 4.0:1 contrast of `text-mute` for secondary text is the project's existing token (the disclosure pill and footer use the full text colour).
