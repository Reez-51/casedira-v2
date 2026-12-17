import { Route, Routes } from 'react-router-dom'

import AuthLayout from './component/AuthLayout'
import CaseLayout from './component/CaseLayout'
import Layout from './component/Layout'
import PublicLayout from './component/PublicLayout'
import { RequireAccess, RequireAuth, SessionSplash } from './component/RouteGuards'
import AcceptInvitePage from './pages/AcceptInvitePage'
import { AuthPlaceholder, EmailLinkPage } from './pages/AuthPages'
import Dashboard from './pages/Dashboard'
import InviteStaffPage from './pages/InviteStaffPage'
import LoginPage from './pages/LoginPage'
import NotFound from './pages/NotFound'
import Placeholder from './pages/Placeholder'
import SignOutPage from './pages/SignOutPage'
import {
  CASE_SECTIONS,
  PATHS,
  PUBLIC_ROUTES,
  STAFF_ROUTES,
  type PublicRoute,
  type StaffRoute,
} from './routes'
import { useApp } from './state/AppContext'
import { AppProvider } from './state/AppProvider'

/*
 * The router. The list of pages is src/routes.ts; this file only turns it into <Route>s:
 *
 *   public   /login ........................ the sign-in form, which draws its own frame
 *            AuthLayout ................... forgot / reset password, accept an invitation
 *            PublicLayout ................. the public forms (submit a case, apply) and their status checks
 *   staff    RequireAuth > Layout > RequireAccess(page)
 *            /cases/:caseId ............... a nested layout: CaseLayout with a tab per section
 *   *        the 404 page, inside the app shell if signed in, in the public frame if not
 */

const NOT_BUILT = 'This screen is not built yet.'

function publicPage(route: PublicRoute) {
  switch (route.page) {
    case 'login':
      return <LoginPage />
    case 'acceptInvite':
      return <AcceptInvitePage />
    case 'emailLink':
      return <EmailLinkPage title={route.label} description={route.description} />
    default:
      return route.layout === 'auth' ? (
        <AuthPlaceholder title={route.label} description={route.description} />
      ) : (
        // The public forms have no dashboard to go back to; the header links to staff sign-in.
        <Placeholder title={route.label} back={null}>
          {route.description} {NOT_BUILT}
        </Placeholder>
      )
  }
}

function staffPage(route: StaffRoute) {
  switch (route.page) {
    case 'caseList':
      return <Dashboard />
    case 'signedOut':
      return <SignOutPage />
    case 'inviteStaff':
      return <InviteStaffPage />
    default:
      return (
        <Placeholder title={route.label}>
          {/* The pages that were already in the sidebar keep their original wording. */}
          {route.description ? `${route.description} ${NOT_BUILT}` : undefined}
        </Placeholder>
      )
  }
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
              const page = (
                <Placeholder title={section.label} back={{ to: PATHS.cases, label: 'Back to cases' }}>
                  {section.description} {NOT_BUILT}
                </Placeholder>
              )
              return section.slug ? (
                <Route key={section.slug} path={section.slug} element={page} />
              ) : (
                <Route key="overview" index element={page} />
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
