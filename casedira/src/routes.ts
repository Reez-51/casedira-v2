/**
 * THE route map. The router (App.tsx), the sidebar and the search box all read from here, so
 * adding or renaming a page is a change in this file. Never hard-code a path elsewhere: use PATHS.
 *
 * Source of truth: the backend's OpenAPI document (`<api origin>/openapi.json`, Swagger UI at
 * `/docs/`). Every route lists, in `api`, the documented endpoints its screen is built on; a
 * route with an empty `api` is NOT backed by the documentation (see the notes at those entries).
 * The only frontend paths the backend names are `/reset-password` and `/accept-invite` (the
 * links in its emails). Every other path is this app's own name for a documented workflow.
 *
 * Two audiences, as in the API:
 *   PUBLIC_ROUTES  no login (the public forms and the sign-in / password pages)
 *   STAFF_ROUTES   signed-in staff only; `access` narrows it to people holding certain permissions
 */
import { accessOf, type StaffRole } from './abilities.ts'
import type { Access } from './permissions.ts'

export const PATHS = {
  /* ---- public ---- */
  landing: '/',
  about: '/about',
  features: '/features',
  howItWorks: '/how-it-works',
  contact: '/contact',
  privacy: '/privacy-policy',
  terms: '/terms',
  login: '/login',
  forgotPassword: '/forgot-password',
  resetPassword: '/reset-password',
  acceptInvite: '/accept-invite',
  acceptInviteToken: '/accept-invite/:token',
  submit: '/submit',
  submitStatus: '/submit/status',
  apply: '/apply',
  applyStatus: '/apply/status',

  /* ---- staff ---- */
  dashboard: '/dashboard',
  cases: '/cases',
  newCase: '/cases/new',
  case: '/cases/:caseId',
  tasks: '/tasks',
  followUps: '/follow-ups',
  submissions: '/submissions',
  submission: '/submissions/:submissionId',
  applications: '/applications',
  application: '/applications/:applicationId',
  staff: '/staff',
  staffHistory: '/staff/history',
  staffInvite: '/staff/invite',
  staffMember: '/staff/:staffId',
  focusAreas: '/focus-areas',
  communityMembers: '/community-members',
  intakeLinks: '/intake-links',
  settings: '/settings',
  faq: '/faq',
  help: '/help',
  logout: '/logout',
} as const

/** Links to the detail pages. Ids are encoded because they end up in a URL. */
export const caseUrl = (id: string) => `/cases/${encodeURIComponent(id)}`
export const submissionUrl = (id: string) => `/submissions/${encodeURIComponent(id)}`
export const applicationUrl = (id: string) => `/applications/${encodeURIComponent(id)}`
export const staffUrl = (id: string) => `/staff/${encodeURIComponent(id)}`

/* ------------------------------------------------------------------------------------------ */

/** Which page component a route renders. */
export type PageKind =
  | 'login' // the existing sign-in form
  | 'landing' // /: the public home page
  | 'about' // /about
  | 'features' // /features
  | 'howItWorks' // /how-it-works
  | 'contact' // /contact
  | 'privacy' // /privacy-policy
  | 'terms' // /terms
  | 'acceptInviteToken' // /accept-invite/:token: hands the token to /accept-invite
  | 'caseList' // the Dashboard (`/dashboard` and `/cases` share it on purpose)
  | 'signedOut' // the sign-out confirmation
  | 'redirect' // sends the visitor to `redirectTo` (an old path that moved)
  | 'forgotPassword' // /forgot-password: ask for a reset link
  | 'resetPassword' // /reset-password: choose a new password with the emailed link
  | 'acceptInvite' // /accept-invite: the invited person chooses a password
  | 'submitCase' // /submit: the open case-submission form
  | 'submissionStatus' // /submit/status
  | 'applyForm' // /apply: the open paralegal application
  | 'applicationStatus' // /apply/status
  | 'newCase' // /cases/new
  | 'tasks' // /tasks
  | 'submissions' // /submissions
  | 'submission' // /submissions/:submissionId
  | 'applications' // /applications
  | 'application' // /applications/:applicationId
  | 'staffList' // /staff
  | 'staffHistory' // /staff/history
  | 'inviteStaff' // /staff/invite: invite a paralegal or a supervisor, resend an invitation
  | 'staffMember' // /staff/:staffId
  | 'focusAreas' // /focus-areas
  | 'intakeLinks' // /intake-links
  | 'settings' // /settings
  | 'placeholder' // not built yet (no endpoint in the documentation)

/**
 * How a public route is framed. `self` = the page draws its own frame (the sign-in form); `auth` = the
 * white sign-in card; `form` = the site header and footer around a narrow column (the public forms);
 * `site` = the site header and footer around full-width sections (the public website pages).
 */
export type PublicLayout = 'self' | 'auth' | 'form' | 'site'

export interface RouteBase {
  /** A react-router path. `:params` are ids, and are checked before the page renders. */
  path: string
  label: string
  page: PageKind
  /** One line for the placeholder page, from the documentation's own summary. */
  description?: string
  /** For `page: 'redirect'`: where the old path now lives. */
  redirectTo?: string
  /** The documented endpoints this screen is built on. Empty = not in the documentation. */
  api: readonly string[]
}

export interface PublicRoute extends RouteBase {
  layout: PublicLayout
}

export interface NavItem {
  icon: string
  /** Pinned to the bottom of the sidebar instead of the main list. */
  footer?: boolean
  /** Show the number of overdue follow-ups next to the label. */
  overdueBadge?: boolean
  /**
   * The role this item is FOR (the sidebar's rule is `navState` in `abilities.ts`). Someone of that role
   * who was not granted what `access` asks for sees it greyed and not clickable, with the reason;
   * anyone else sees it only when granted. No `area` = hidden from whoever may not open it.
   * The backend names no audience per screen: the four supervisor areas below follow its wording
   * ("supervisors usually have it, paralegals do not") and are an assumption, reported in docs/permissions.md.
   */
  area?: StaffRole
}

export interface StaffRoute extends RouteBase {
  /** Omitted = any signed-in staff member. */
  access?: Access
  /** Present = shown in the sidebar, to the people whose `access` allows it. */
  nav?: NavItem
}

/* ---- public ---------------------------------------------------------------------------- */

export const PUBLIC_ROUTES: readonly PublicRoute[] = [
  /* The public website. Not backed by the API: static pages (the contact form has no endpoint; see
     docs/public-site.md). They are open to everyone, signed in or not. */
  {
    path: PATHS.landing,
    label: 'Home',
    page: 'landing',
    layout: 'site',
    description: 'What CaseDira is, what it does, and where to start.',
    api: [],
  },
  { path: PATHS.about, label: 'About', page: 'about', layout: 'site', api: [] },
  { path: PATHS.features, label: 'Features', page: 'features', layout: 'site', api: [] },
  { path: PATHS.howItWorks, label: 'How it works', page: 'howItWorks', layout: 'site', api: [] },
  {
    // There is no contact endpoint in the documentation: the form sends through a configured mailto: address.
    path: PATHS.contact,
    label: 'Contact',
    page: 'contact',
    layout: 'site',
    api: [],
  },
  { path: PATHS.privacy, label: 'Privacy policy', page: 'privacy', layout: 'site', api: [] },
  { path: PATHS.terms, label: 'Terms and conditions', page: 'terms', layout: 'site', api: [] },
  {
    path: PATHS.login,
    label: 'Sign in',
    page: 'login',
    layout: 'self',
    api: ['POST /auth/login', 'POST /auth/refresh', 'GET /auth/me'],
  },
  {
    path: PATHS.forgotPassword,
    label: 'Forgot password',
    page: 'forgotPassword',
    layout: 'auth',
    description: 'Ask for a password-reset link by email.',
    api: ['POST /auth/forgot-password'],
  },
  {
    // The backend's reset email links here, with the token in the #fragment.
    path: PATHS.resetPassword,
    label: 'Reset password',
    page: 'resetPassword',
    layout: 'auth',
    description: 'Choose a new password with the link from your email.',
    api: ['POST /auth/reset-password'],
  },
  {
    // The backend's invitation email links here, with the token in the #fragment.
    path: PATHS.acceptInvite,
    label: 'Accept invitation',
    page: 'acceptInvite',
    layout: 'auth',
    description: 'Activate your account by choosing a password.',
    api: ['POST /auth/accept-invite'],
  },
  {
    // The invitation link with the token in the PATH. The backend's emails use the #fragment form
    // (`/accept-invite#token=...`); this one hands the token to that page and clears the address bar.
    path: PATHS.acceptInviteToken,
    label: 'Accept invitation',
    page: 'acceptInviteToken',
    layout: 'auth',
    description: 'Activate your account by choosing a password.',
    api: ['POST /auth/accept-invite'],
  },
  {
    path: PATHS.submit,
    label: 'Submit a case',
    page: 'submitCase',
    layout: 'form',
    description: 'The open case-submission form. No login is needed.',
    api: ['GET /public/focus-areas', 'POST /public/submissions/uploads', 'POST /public/submissions'],
  },
  {
    path: PATHS.submitStatus,
    label: 'Check on a submission',
    page: 'submissionStatus',
    layout: 'form',
    description: 'Check how a submission is going, with its reference and access code.',
    api: ['POST /public/submissions/status'],
  },
  {
    path: PATHS.apply,
    label: 'Apply to become a paralegal',
    page: 'applyForm',
    layout: 'form',
    description: 'The open application form for people who want to become paralegals.',
    api: ['GET /public/focus-areas', 'POST /public/applications/uploads', 'POST /public/applications'],
  },
  {
    path: PATHS.applyStatus,
    label: 'Check on an application',
    page: 'applicationStatus',
    layout: 'form',
    description: 'Check on, or withdraw, an application with its reference and access code.',
    api: ['POST /public/applications/status', 'POST /public/applications/withdraw'],
  },
]

/* ---- staff ----------------------------------------------------------------------------- */

// Every `access` below comes from the one permission table (`abilities.ts`), never typed out here.
const SUBMISSIONS_ACCESS = accessOf('openSubmissions')
const APPLICATIONS_ACCESS = accessOf('openApplications')

export const STAFF_ROUTES: readonly StaffRoute[] = [
  /* The case list. The server returns only the cases the person may see (everyone may open the
     page; someone who may see none gets an empty list), so there is no `access` here. */
  {
    path: PATHS.dashboard,
    label: 'Dashboard',
    page: 'caseList',
    nav: { icon: '⬢' },
    api: ['GET /cases', 'GET /focus-areas'],
  },
  {
    path: PATHS.cases,
    label: 'Cases',
    page: 'caseList',
    nav: { icon: '▤' },
    api: ['GET /cases', 'GET /focus-areas'],
  },
  {
    // Creating needs create_cases, and view_all_cases to see the case afterwards (POST /cases).
    path: PATHS.newCase,
    label: 'New case',
    page: 'newCase',
    access: accessOf('createCase'),
    description: 'Open a case directly, for a walk-in client.',
    api: ['POST /cases', 'GET /focus-areas'],
  },
  {
    // The backend's name for follow-ups and deadlines is "tasks" (GET /tasks). The overdue badge
    // counts open tasks assigned to the signed-in person whose due date is before today.
    path: PATHS.tasks,
    label: 'Tasks',
    page: 'tasks',
    nav: { icon: '↻', overdueBadge: true },
    description: 'Tasks and deadlines across the cases you may see: "my tasks", overdue and upcoming.',
    api: ['GET /tasks'],
  },
  {
    // The old name of the sidebar item. `/follow-ups` is not in the documentation; /tasks is.
    path: PATHS.followUps,
    label: 'Follow-ups',
    page: 'redirect',
    redirectTo: PATHS.tasks,
    api: [],
  },

  {
    path: PATHS.submissions,
    label: 'Submissions',
    page: 'submissions',
    access: SUBMISSIONS_ACCESS,
    nav: { icon: '✉', area: 'supervisor' },
    description: 'The inbox of case submissions: triage by stage, conflict check and notes.',
    api: ['GET /submissions'],
  },
  {
    path: PATHS.submission,
    label: 'Submission',
    page: 'submission',
    access: SUBMISSIONS_ACCESS,
    description: 'One submission in full, with its files and history.',
    api: [
      'GET /submissions/{id}',
      'PATCH /submissions/{id}',
      'GET /submissions/{id}/files/{fileId}/link',
      'POST /submissions/{id}/convert',
    ],
  },

  {
    path: PATHS.applications,
    label: 'Applications',
    page: 'applications',
    access: APPLICATIONS_ACCESS,
    nav: { icon: '✎', area: 'supervisor' },
    description: 'Paralegal applications: stages, notes and files.',
    api: ['GET /applications'],
  },
  {
    path: PATHS.application,
    label: 'Application',
    page: 'application',
    access: APPLICATIONS_ACCESS,
    description: 'One application in full, with its referees, files and history.',
    api: [
      'GET /applications/{id}',
      'PATCH /applications/{id}',
      'GET /applications/{id}/files/{fileId}/link',
      'POST /applications/{id}/invite',
    ],
  },

  {
    path: PATHS.staff,
    label: 'Staff',
    page: 'staffList',
    access: accessOf('openStaff'),
    nav: { icon: '☻', area: 'supervisor' },
    description: 'The team: supervisors and paralegals.',
    api: ['GET /staff'],
  },
  {
    path: PATHS.staffHistory,
    label: 'Staff history',
    page: 'staffHistory',
    access: accessOf('openStaff'),
    description: 'Who changed whom: the audit trail of the team.',
    api: ['GET /staff/history'],
  },
  {
    path: PATHS.staffInvite,
    label: 'Invite staff',
    page: 'inviteStaff',
    access: accessOf('inviteStaff'),
    nav: { icon: '＋', area: 'supervisor' },
    description: 'Invite a paralegal or a supervisor by email. They choose their own password.',
    api: [
      'POST /staff/paralegals',
      'POST /staff/supervisors',
      'POST /staff/{id}/resend-invite',
      'GET /staff',
      'GET /focus-areas',
    ],
  },
  {
    // "Needs view_staff, except that anyone may read their own" (GET /staff/{id}).
    path: PATHS.staffMember,
    label: 'Staff member',
    page: 'staffMember',
    access: { ...accessOf('openStaff'), orOwn: 'staffId' },
    description: 'One person: their details, status, permissions and focus areas.',
    api: [
      'GET /staff/{id}',
      'PATCH /staff/{id}',
      'PATCH /staff/{id}/status',
      'PATCH /staff/{id}/permissions',
      'PATCH /staff/{id}/role',
      'GET /staff/{id}/focus-areas',
      'PUT /staff/{id}/focus-areas',
      'POST /staff/{id}/resend-invite',
      'GET /staff/history',
      'GET /focus-areas',
    ],
  },
  {
    // Any signed-in staff may list them; creating or changing one needs manage_focus_areas.
    path: PATHS.focusAreas,
    label: 'Focus areas',
    page: 'focusAreas',
    nav: { icon: '◎' },
    description: 'The categories cases belong to.',
    api: ['GET /focus-areas', 'POST /focus-areas', 'PATCH /focus-areas/{id}'],
  },

  /* Pages that were here before this route map and have NO endpoint in the documentation.
     They are kept as they were (a placeholder in the sidebar); each is a product decision. */
  { path: PATHS.communityMembers, label: 'Community members', page: 'placeholder', nav: { icon: '☺' }, api: [] },
  { path: PATHS.intakeLinks, label: 'Intake links', page: 'intakeLinks', nav: { icon: '⛓' }, api: ['GET /public/focus-areas'] },
  { path: PATHS.settings, label: 'Settings', page: 'settings', nav: { icon: '⚙' }, api: ['GET /auth/me'] },
  { path: PATHS.faq, label: 'FAQ', page: 'placeholder', nav: { icon: '?' }, api: [] },
  { path: PATHS.help, label: 'Contact us / Help', page: 'placeholder', nav: { icon: '✆' }, api: [] },

  {
    path: PATHS.logout,
    label: 'Log out',
    page: 'signedOut',
    nav: { icon: '⏻', footer: true },
    api: ['POST /auth/logout'],
  },
]

/* ---- one case, in sections (a nested layout) --------------------------------------------- */

export interface CaseSection {
  /** The path under /cases/:caseId. `''` is the overview (the index route). */
  slug: string
  label: string
  description: string
  api: readonly string[]
}

/**
 * The sections of /cases/:caseId, one per sub-resource the API documents. Every one is open to
 * "anyone who may see the case" (otherwise the server answers 404), so no extra `access`.
 */
export const CASE_SECTIONS: readonly CaseSection[] = [
  {
    slug: '',
    label: 'Overview',
    description: 'The case in full: the client, the incident, who is assigned.',
    api: ['GET /cases/{id}', 'PATCH /cases/{id}', 'PUT /cases/{id}/assignments'],
  },
  {
    slug: 'timeline',
    label: 'Timeline',
    description: 'Notes and everything that happened, newest first.',
    api: ['GET /cases/{id}/timeline'],
  },
  {
    slug: 'notes',
    label: 'Notes',
    description: 'The notes of the case.',
    api: ['GET /cases/{id}/notes', 'POST /cases/{id}/notes'],
  },
  {
    slug: 'parties',
    label: 'Parties',
    description: 'The other people in the matter: the opposing party, witnesses and counsel.',
    api: [
      'GET /cases/{id}/parties',
      'POST /cases/{id}/parties',
      'PATCH /cases/{id}/parties/{partyId}',
      'DELETE /cases/{id}/parties/{partyId}',
    ],
  },
  {
    slug: 'documents',
    label: 'Documents',
    description: 'The documents of the case.',
    api: [
      'GET /cases/{id}/documents',
      'POST /cases/{id}/documents/uploads',
      'POST /cases/{id}/documents',
      'GET /cases/{id}/documents/{docId}/link',
      'POST /cases/{id}/documents/{docId}/remove',
    ],
  },
  {
    slug: 'tasks',
    label: 'Tasks',
    description: 'The tasks and deadlines of the case.',
    api: ['GET /cases/{id}/tasks', 'POST /cases/{id}/tasks', 'PATCH /cases/{id}/tasks/{taskId}'],
  },
]

/* ---- derived ----------------------------------------------------------------------------- */

/** Pages that show the case list. Typing in search from any other page jumps to PATHS.dashboard. */
export const CASE_LIST_PATHS: string[] = STAFF_ROUTES.filter((r) => r.page === 'caseList').map(
  (r) => r.path,
)

/** Every id in the API is a UUID (`format: uuid` on all the path parameters). */
export const ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/**
 * The URL is untrusted input: a route param that can't be an id can't be a real page either, so
 * it is a 404 without ever asking the server. (`*` is react-router's own catch-all param.)
 */
export function paramsAreIds(params: Readonly<Record<string, string | undefined>>): boolean {
  return Object.entries(params).every(
    ([name, value]) => name === '*' || (value !== undefined && ID_PATTERN.test(value)),
  )
}

/**
 * Where to go after signing in: the page the person was sent away from (router state, set when
 * a signed-out visit to a staff page was redirected), else the dashboard. Only same-site paths
 * count, and never the sign-in or sign-out pages.
 */
export function returnPathFrom(state: unknown): string {
  const from = (state as { from?: { pathname?: unknown; search?: unknown } } | null)?.from
  const pathname = typeof from?.pathname === 'string' ? from.pathname : ''
  const search = typeof from?.search === 'string' ? from.search : ''

  if (!pathname.startsWith('/') || pathname.startsWith('//')) return PATHS.dashboard
  if (pathname === PATHS.login || pathname === PATHS.logout) return PATHS.dashboard
  return pathname + search
}

/**
 * After someone activates their account (`/accept-invite`) they are sent to the sign-in page with the
 * email the server confirmed, in router state: `{ activated: 'name@org.org' }`. The sign-in form shows
 * a "your account is active" note and pre-fills the email. Only a plausible email string counts: the
 * state is ours, but a hand-built history entry could hold anything.
 */
export function activatedEmailFrom(state: unknown): string | null {
  const email = (state as { activated?: unknown } | null)?.activated
  if (typeof email !== 'string' || email.length === 0 || email.length > 254) return null
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : null
}

/**
 * After a password reset (`/reset-password`) the person is sent to the sign-in page with router state
 * `{ passwordReset: true }`; the form shows a "password changed" note. Only a literal `true` counts.
 */
export function passwordResetFrom(state: unknown): boolean {
  return (state as { passwordReset?: unknown } | null)?.passwordReset === true
}
