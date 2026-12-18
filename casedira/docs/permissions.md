# Roles, permissions and the sidebar

Built 2026-12-18. The code is `src/abilities.ts` (the table and the rules, pure and unit-tested), `src/permissions.ts` (the 16 keys and `can()`), `src/state/useCan.ts` (the hook), `src/routes.ts` (each route's `access` and each sidebar item's `area`) and `src/component/Sidebar.tsx`. The backend's OpenAPI document is the source of truth; **everything below was checked against it and against a stand-in server, not against the live API.**

## What exists in the product (and nothing more)

- **Two roles:** `supervisor` and `paralegal` (`StaffProfile.role`). `title` ("Director", "Team Lead") is a label that grants nothing. `is_director` marks the one protected account: nobody else may suspend, demote or edit it.
- **16 permission keys**, the `permissions` object of `GET /auth/me`: `view_staff`, `onboard_paralegals`, `edit_paralegals`, `manage_paralegal_status`, `manage_paralegal_focus`, `manage_supervisors`, `manage_focus_areas`, `view_all_cases`, `view_focus_cases`, `create_cases`, `edit_cases`, `assign_cases`, `view_case_submissions`, `manage_case_submissions`, `view_paralegal_applications`, `manage_paralegal_applications`.
- **Authorization is the keys, never the role.** The role only decides how the sidebar treats an item the person does not hold (below). A key that is missing or not `true` is not granted.
- **Supervisor presets** (`PATCH /staff/{id}/permissions`): *Standard* (the default) is every key except `manage_supervisors`; *Full* is every key. A paralegal's keys are set as a list. What a *new paralegal* gets ("the standard paralegal permissions") is **not listed anywhere in the contract** (see the gaps).
- The server enforces all of it. Hiding a control is a convenience, and every write still handles its `403`.

## One table: `ABILITIES`

Every screen and every control reads its rule from here by name (`can('createCase')`, `accessOf('openStaff')`). A test fails if a rule names a key the backend does not have, if an ability enforces no documented operation, if a route's rule is not from the table, or if a new permission key is added to the app and no ability uses it.

| Ability | Kind | Needs | Documented operations |
| --- | --- | --- | --- |
| `openSubmissions` | view | `view_case_submissions` or `manage_case_submissions` | `GET /submissions`, `GET /submissions/{id}` |
| `openApplications` | view | `view_paralegal_applications` or `manage_paralegal_applications` | `GET /applications`, `GET /applications/{id}` |
| `openStaff` | view | `view_staff` | `GET /staff`, `GET /staff/history`, `GET /staff/{id}` (anyone may read their own: `orOwn`) |
| `inviteStaff` | manage-users | `onboard_paralegals` or `manage_supervisors` | `POST /staff/paralegals`, `POST /staff/supervisors`, `POST /staff/{id}/resend-invite` |
| `createCase` | create | `create_cases` + `view_all_cases` | `POST /cases` |
| `inviteParalegal` | manage-users | `onboard_paralegals` | `POST /staff/paralegals` |
| `inviteSupervisor` | manage-users | `manage_supervisors` | `POST /staff/supervisors` |
| `chooseFocusAreas` | manage-users | `manage_paralegal_focus` | `PUT /staff/{id}/focus-areas`, and with an invitation |
| `changeStaffAccess` | manage-users | `manage_supervisors` or `manage_paralegal_status` | `PATCH /staff/{id}/status`, `/permissions`, `/role` |
| `manageFocusAreas` | edit | `manage_focus_areas` | `POST /focus-areas`, `PATCH /focus-areas/{id}` |
| `triageSubmission` | approve | `manage_case_submissions` | `PATCH /submissions/{id}` |
| `convertSubmission` | approve | `manage_case_submissions` + `create_cases` | `POST /submissions/{id}/convert` |
| `reviewApplication` | approve | `manage_paralegal_applications` | `PATCH /applications/{id}` |
| `inviteApplicant` | approve | `manage_paralegal_applications` + `onboard_paralegals` | `POST /applications/{id}/invite` |
| `assignCase` | edit | `assign_cases` | `PUT /cases/{id}/assignments` |
| `seeEveryCase` | view | `view_all_cases` | `GET /cases` |
| `editCase` | edit | `edit_cases` | `PATCH /cases/{id}` (plus the case rule below) |
| `editEveryCase` | edit | `edit_cases` + `view_all_cases` | notes, tasks, parties (including `DELETE .../parties/{partyId}`), documents (plus the case rule below) |
| `hideDocument` | delete | `edit_cases` + `view_all_cases` | `POST /cases/{id}/documents/{docId}/remove` (hides; never deletes) |

*Kind* is the closest documented meaning of the checklist's verbs; it is documentation, the app does not branch on it.

### Rules that need the case

- **Changing the case** (`PATCH /cases/{id}`): `edit_cases`, and "every case with `view_all_cases`, otherwise only one you are assigned to" (`mayEditCase`). A paralegal assigned to a case but without `edit_cases` therefore cannot edit it.
- **Writing on the case** (notes, tasks, parties, documents): "only a paralegal assigned to the case, or a supervisor with `edit_cases` AND `view_all_cases`" (`mayWriteOnCase`). Who is assigned is on the case (`GET /cases/{id}`), not in the permissions.
- **Hiding a document** is stricter: only the supervisor with both keys. An assigned paralegal is refused by the server, and the app does not offer the button.
- **Staff pages:** who may suspend, re-role or re-permission *whom* depends on the person (nobody changes their own, nobody changes the Director). That stays in `forms/staff.ts` `abilitiesOf`, which was already centralised and tested.

## The sidebar

Per item and person (`navState`, `abilities.ts`):

| The person | What they see |
| --- | --- |
| holds what the item needs | an ordinary link |
| does not, and the item is in **their own role's area** (`nav.area`) | the item **greyed**, not a link, with a tooltip saying what it needs |
| does not, and the item is not their role's area | **not shown** |
| any item that needs nothing (Dashboard, Cases, Tasks, Focus areas, Intake links, Settings, Community members, FAQ, Help, Log out) | always a link, for every signed-in person |

The greyed item is a `<span role="link" aria-disabled="true">` with no `href`: clicking or pressing Enter does nothing. It stays focusable so the reason can be reached with the keyboard; the reason is also read by a screen reader (`aria-describedby`), shows as a tooltip on hover and on focus, and closes with Escape. The tooltip is drawn in a portal at fixed coordinates (under the item on the phone's horizontal strip), because the scrolling `<nav>` would cut it off. Styling is `text-mute opacity-60 cursor-not-allowed` with no hover fill: no new colour.

**Which items are a supervisor area** (`area: 'supervisor'` in `routes.ts`): Submissions, Applications, Staff, Invite staff. The backend does not say which role a screen is *for*. These four follow its wording ("supervisors usually have it, paralegals do not": `view_staff`, `edit_cases`...) and are an **assumption for the owner to confirm**. To change it, edit the `area` on the route; nothing else depends on it.

What follows: a *supervisor* whose custom permission set leaves out Staff sees it greyed; a *paralegal* never sees a greyed item, so the supervisor areas simply are not there; but a paralegal (or anyone) who *was granted* what an area needs sees it as a link, because the keys decide, not the role.

### Typed URLs

`RequireAccess` shows the "You don't have access to this page" page (not a redirect, no request to the server) for every route whose rule the person does not meet, and a 404 for a malformed id. That page now says what is needed in words and keys ("See the team and staff profiles (`view_staff`)"). `/staff/:staffId` is the one rule with a second way in: your own id.

## What each kind of person sees

Checked in a browser against the stand-in server (the keys are the contract's presets; the paralegal rows are **assumed**, see the gaps):

| Person (stand-in persona) | Staff / Invite staff / Submissions / Applications | `New case` button |
| --- | --- | --- |
| Director or *Full* preset (`director`) | all four links | yes |
| *Standard* preset (`standard`): no `manage_supervisors` | all four links (Invite staff through `onboard_paralegals`); the invitation page offers paralegals only | yes |
| Supervisor with only `view_all_cases` + `create_cases` (`limited`) | all four greyed with tooltips | yes (`/cases/new` opens) |
| Supervisor with no keys (`baresup`) | all four greyed | no |
| Paralegal, no extra keys (`paralegal`) | none shown | no |
| Paralegal in focus areas (`focuspara`: `view_focus_cases`) | none shown | no |
| Paralegal granted `view_case_submissions` (`triagepara`) | Submissions as a link; the others not shown; the submission page is read-only | no |

## Gaps: what the checklist asks for that the product does not have

Nothing below was invented. Each needs a backend or product decision first.

1. **Manage settings: nothing to gate.** There is no firm-wide settings endpoint or permission. `/settings` is the signed-in person's own read-only profile (`GET /auth/me`). The nearest administrative setting is the focus-area list, gated by `manage_focus_areas` (`manageFocusAreas`).
2. **Export data: no endpoint, no permission, no screen.** Nothing in the OpenAPI document exports anything, and the app has no export or CSV control to gate.
3. **Delete: no delete permission.** The only `DELETE` in the API removes a party from a case; "removing" a document only hides it (`POST .../remove`, a reason is required, no restore). Both are covered by case-edit rights (`editEveryCase`, `hideDocument`). Tasks and notes are never deleted.
4. **Approve: no approve permission.** Accepting or declining a submission or application is the `manage_case_submissions` / `manage_paralegal_applications` key; turning a submission into a case or inviting an applicant also needs `create_cases` / `onboard_paralegals`.
5. **A new paralegal's default permissions are not documented.** The contract says "the standard paralegal permissions" and that paralegals usually lack `edit_cases` and `view_staff`, but never lists them. The paralegal test personas are assumptions. The app does not depend on the default: it reads whatever `GET /auth/me` returns.
6. **Which role an item is for is not in the contract.** Only the four supervisor areas are marked (the assumption above). Nothing says whether a paralegal should be shown a greyed "Staff"; the app hides it.
7. **`view_focus_cases` and `edit_paralegals` have no control of their own.** The server cuts the case list by `view_focus_cases`, and `edit_paralegals` is decided per person in `forms/staff.ts`. A test pins this list, so a new permission cannot be forgotten.
8. **Placeholders** (`/community-members`, `/faq`, `/help`) have no endpoint; they are open to every signed-in person.
9. **Not verified against the live API.** The roles/permissions of a real paralegal account, the live `403` wording and the Director's real permission object have not been seen.

## How to change a rule

1. Find or add the ability in `src/abilities.ts` (a documented operation is required).
2. Use it by name: `can('name')` in a component, `accessOf('name')` in `routes.ts`.
3. `npm test` (the table, the route map and the sidebar matrix are tested) and check a persona in a browser.
