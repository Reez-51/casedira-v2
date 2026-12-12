/**
 * The single list of pages. The sidebar, the router (App.tsx) and the search box all read
 * from here, so adding or renaming a page is a one-line change in this file.
 */

export const PATHS = {
  home: '/',
  cases: '/cases',
  followUps: '/follow-ups',
  communityMembers: '/community-members',
  intakeLinks: '/intake-links',
  settings: '/settings',
  faq: '/faq',
  help: '/help',
  logout: '/logout',
} as const

/** Which page component a route renders. */
export type PageKind = 'caseList' | 'placeholder' | 'signedOut'

export interface AppRoute {
  path: string
  label: string
  icon: string
  page: PageKind
  /** Show the number of overdue follow-ups next to the label. */
  overdueBadge?: boolean
  /** Pinned to the bottom of the sidebar instead of the main list. */
  footer?: boolean
}

export const APP_ROUTES: AppRoute[] = [
  { path: PATHS.home, label: 'Dashboard', icon: '⬢', page: 'caseList' },
  // The dashboard doubles as the case list and the follow-up list for now.
  { path: PATHS.cases, label: 'Cases', icon: '▤', page: 'caseList' },
  { path: PATHS.followUps, label: 'Follow-ups', icon: '↻', page: 'caseList', overdueBadge: true },
  { path: PATHS.communityMembers, label: 'Community members', icon: '☺', page: 'placeholder' },
  { path: PATHS.intakeLinks, label: 'Intake links', icon: '⛓', page: 'placeholder' },
  { path: PATHS.settings, label: 'Settings', icon: '⚙', page: 'placeholder' },
  { path: PATHS.faq, label: 'FAQ', icon: '?', page: 'placeholder' },
  { path: PATHS.help, label: 'Contact us / Help', icon: '✆', page: 'placeholder' },
  { path: PATHS.logout, label: 'Log out', icon: '⏻', page: 'signedOut', footer: true },
]

/** Pages that show the case list. Typing in search from any other page jumps to PATHS.home. */
export const CASE_LIST_PATHS: string[] = APP_ROUTES.filter((r) => r.page === 'caseList').map(
  (r) => r.path,
)
