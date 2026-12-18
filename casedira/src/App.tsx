import type { ComponentType } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'

import AuthLayout from './component/AuthLayout'
import CaseLayout from './component/CaseLayout'
import Layout from './component/Layout'
import PublicLayout from './component/PublicLayout'
import { RequireAccess, RequireAuth, SessionSplash } from './component/RouteGuards'
import SiteLayout from './component/site/SiteLayout'
import AcceptInvitePage from './pages/AcceptInvitePage'
import { AuthPlaceholder } from './pages/AuthPages'
import ForgotPasswordPage from './pages/auth/ForgotPasswordPage'
import ResetPasswordPage from './pages/auth/ResetPasswordPage'
import CaseDocumentsPage from './pages/cases/CaseDocumentsPage'
import CaseNotesPage from './pages/cases/CaseNotesPage'
import CaseOverviewPage from './pages/cases/CaseOverviewPage'
import CasePartiesPage from './pages/cases/CasePartiesPage'
import CaseTasksPage from './pages/cases/CaseTasksPage'
import CaseTimelinePage from './pages/cases/CaseTimelinePage'
import NewCasePage from './pages/cases/NewCasePage'
import Dashboard from './pages/Dashboard'
import InviteStaffPage from './pages/InviteStaffPage'
import LoginPage from './pages/LoginPage'
import NotFound from './pages/NotFound'
import Placeholder from './pages/Placeholder'
import ApplicationStatusPage from './pages/public/ApplicationStatusPage'
import ApplyPage from './pages/public/ApplyPage'
import AboutPage from './pages/public/site/AboutPage'
import AcceptInviteTokenPage from './pages/public/site/AcceptInviteTokenPage'
import ContactPage from './pages/public/site/ContactPage'
import FeaturesPage from './pages/public/site/FeaturesPage'
import HomePage from './pages/public/site/HomePage'
import HowItWorksPage from './pages/public/site/HowItWorksPage'
import PrivacyPage from './pages/public/site/PrivacyPage'
import TermsPage from './pages/public/site/TermsPage'
import SubmissionStatusPage from './pages/public/SubmissionStatusPage'
import SubmitCasePage from './pages/public/SubmitCasePage'
import SignOutPage from './pages/SignOutPage'
import ApplicationPage from './pages/staff/applications/ApplicationPage'
import ApplicationsPage from './pages/staff/applications/ApplicationsPage'
import FocusAreasPage from './pages/staff/FocusAreasPage'
import IntakeLinksPage from './pages/staff/IntakeLinksPage'
import SettingsPage from './pages/staff/SettingsPage'
import SubmissionPage from './pages/staff/submissions/SubmissionPage'
import SubmissionsPage from './pages/staff/submissions/SubmissionsPage'
import TasksPage from './pages/staff/tasks/TasksPage'
import StaffHistoryPage from './pages/staff/team/StaffHistoryPage'
import StaffListPage from './pages/staff/team/StaffListPage'
import StaffMemberPage from './pages/staff/team/StaffMemberPage'
import {
  CASE_SECTIONS,
  PATHS,
  PUBLIC_ROUTES,
  STAFF_ROUTES,
  type PageKind,
  type PublicRoute,
  type StaffRoute,
} from './routes'
import { useApp } from './state/AppContext'
import { AppProvider } from './state/AppProvider'

/*
 * The router. The list of pages is src/routes.ts; this file only turns it into <Route>s:
 *
 *   public   /login ........................ the sign-in form, which draws its own frame
 *            SiteLayout ................... the public website: home, about, features, how it works, contact, legal
 *            AuthLayout ................... forgot / reset password, accept an invitation
 *            PublicLayout ................. the public forms (submit a case, apply) and their status checks
 *   staff    RequireAuth > Layout > RequireAccess(page)
 *            /cases/:caseId ............... a nested layout: CaseLayout with a tab per section
 *   *        the 404 page, inside the app shell if signed in, in the public frame if not
 */

const NOT_BUILT = 'This screen is not built yet.'

/** Public screens, by page kind. A kind that is not here (and is not the sign-in form) is a stand-in. */
const PUBLIC_PAGES: Partial<Record<PageKind, ComponentType>> = {
  landing: HomePage,
  about: AboutPage,
  features: FeaturesPage,
  howItWorks: HowItWorksPage,
  contact: ContactPage,
  privacy: PrivacyPage,
  terms: TermsPage,
  acceptInvite: AcceptInvitePage,
  acceptInviteToken: AcceptInviteTokenPage,
  forgotPassword: ForgotPasswordPage,
  resetPassword: ResetPasswordPage,
  submitCase: SubmitCasePage,
  submissionStatus: SubmissionStatusPage,
  applyForm: ApplyPage,
  applicationStatus: ApplicationStatusPage,
}

/** Staff screens, by page kind. */
const STAFF_PAGES: Partial<Record<PageKind, ComponentType>> = {
  caseList: Dashboard,
  signedOut: SignOutPage,
  newCase: NewCasePage,
  tasks: TasksPage,
  submissions: SubmissionsPage,
  submission: SubmissionPage,
  applications: ApplicationsPage,
  application: ApplicationPage,
  staffList: StaffListPage,
  staffHistory: StaffHistoryPage,
  inviteStaff: InviteStaffPage,
  staffMember: StaffMemberPage,
  focusAreas: FocusAreasPage,
  intakeLinks: IntakeLinksPage,
  settings: SettingsPage,
}

/** The sections of /cases/:caseId, by `CASE_SECTIONS` slug (`''` is the overview). */
const CASE_PAGES: Record<string, ComponentType> = {
  '': CaseOverviewPage,
  timeline: CaseTimelinePage,
  notes: CaseNotesPage,
  parties: CasePartiesPage,
  documents: CaseDocumentsPage,
  tasks: CaseTasksPage,
}

function publicPage(route: PublicRoute) {
  if (route.page === 'login') return <LoginPage />
  const Page = PUBLIC_PAGES[route.page]
  if (Page) return <Page />
  return route.layout === 'auth' ? (
    <AuthPlaceholder title={route.label} description={route.description} />
  ) : (
    // The public forms have no dashboard to go back to; the header links to staff sign-in.
    <Placeholder title={route.label} back={null}>
      {route.description} {NOT_BUILT}
    </Placeholder>
  )
}

function staffPage(route: StaffRoute) {
  if (route.page === 'redirect' && route.redirectTo) return <Navigate to={route.redirectTo} replace />
  const Page = STAFF_PAGES[route.page]
  if (Page) return <Page />
  // Pages with no endpoint in the documentation keep their original wording.
  return (
    <Placeholder title={route.label}>
      {route.description ? `${route.description} ${NOT_BUILT}` : undefined}
    </Placeholder>
  )
}

/** An unknown URL. Whoever you are, you get a 404, framed the way the rest of your pages are. */
function NotFoundRoute() {
  const { authenticated, authLoading } = useApp()

  if (authLoading) return <SessionSplash />
  if (authenticated) {
    return (
      <Layout>
        <NotFound />
      </Layout>
    )
  }
  return (
    <PublicLayout>
      <NotFound />
    </PublicLayout>
  )
}

function publicRoutesOf(layout: PublicRoute['layout']) {
  return PUBLIC_ROUTES.filter((route) => route.layout === layout).map((route) => (
    <Route key={route.path} path={route.path} element={publicPage(route)} />
  ))
}

function AppRoutes() {
  return (
    <Routes>
      {/* Public */}
      {publicRoutesOf('self')}
      <Route element={<SiteLayout />}>{publicRoutesOf('site')}</Route>
      <Route element={<AuthLayout />}>{publicRoutesOf('auth')}</Route>
      <Route element={<PublicLayout />}>{publicRoutesOf('form')}</Route>

      {/* Staff: signed in, then the app shell, then (per page) the permissions */}
      <Route element={<RequireAuth />}>
        <Route element={<Layout />}>
          {STAFF_ROUTES.map((route) => (
            <Route
              key={route.path}
              path={route.path}
              element={<RequireAccess access={route.access}>{staffPage(route)}</RequireAccess>}
            />
          ))}

          {/* One case, in sections. Its own path, so `/cases/new` still wins over `:caseId`. */}
          <Route
            path={PATHS.case}
            element={
              <RequireAccess>
                <CaseLayout />
              </RequireAccess>
            }
          >
            {CASE_SECTIONS.map((section) => {
              const Page = CASE_PAGES[section.slug]
              return section.slug ? (
                <Route key={section.slug} path={section.slug} element={<Page />} />
              ) : (
                <Route key="overview" index element={<Page />} />
              )
            })}
          </Route>
        </Route>
      </Route>

      {/* Anything else */}
      <Route path="*" element={<NotFoundRoute />} />
    </Routes>
  )
}

function App() {
  return (
    <AppProvider>
      <AppRoutes />
    </AppProvider>
  )
}

export default App
