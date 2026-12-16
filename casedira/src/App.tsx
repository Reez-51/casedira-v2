
import { useState, type FormEvent } from 'react'
import {
  Navigate,
  Outlet,
  Route,
  Routes,
  useNavigate,
} from 'react-router-dom'

import Layout from './component/Layout'
import Dashboard from './pages/Dashboard'
import Placeholder from './pages/Placeholder'
import { APP_ROUTES, type AppRoute } from './routes'
import { AppProvider, } from './state/AppProvider'
import { useApp } from './state/AppContext'

/* ===== PROTECTED STAFF AREA ===== */

function RequireAuth() {
  const { authenticated, authLoading } = useApp()

  if (authLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <p className="text-sm text-gray-500">Restoring your staff session...</p>
      </div>
    )
  }

  if (!authenticated) {
    return <Navigate to="/login" replace />
  }

  return <Outlet />
}

/* ===== LOGIN PAGE ===== */

function LoginPage() {
  const { login, authenticated, authLoading } = useApp()
  const navigate = useNavigate()

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  if (authLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <p className="text-sm text-gray-500">Checking your session...</p>
      </div>
    )
  }

  if (authenticated) {
    return <Navigate to="/" replace />
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setSubmitting(true)

    try {
      await login(email.trim(), password)
      navigate('/', { replace: true })
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Sign-in failed. Please check your details.',
      )
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-surface px-4 py-10">
      <section className="w-full max-w-md rounded-2xl bg-white p-8 shadow-sm">
        <div className="mb-8">
          <h1 className="text-3xl font-bold tracking-tight text-primary">
            CaseDira
          </h1>
          <p className="mt-2 text-sm text-gray-500">
            Staff workspace
          </p>
        </div>

        <h2 className="text-xl font-semibold text-gray-900">
          Sign in
        </h2>

        <p className="mt-1 mb-6 text-sm text-gray-500">
          Enter your staff account details to continue.
        </p>

        <form onSubmit={handleSubmit} className="space-y-5">
          <div>
            <label
              htmlFor="email"
              className="mb-2 block text-sm font-medium text-gray-700"
            >
              Email address
            </label>

            <input
              id="email"
              type="email"
              autoComplete="username"
              required
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              className="w-full rounded-lg border border-gray-300 px-3 py-3 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
              placeholder="you@example.com"
            />
          </div>

          <div>
            <label
              htmlFor="password"
              className="mb-2 block text-sm font-medium text-gray-700"
            >
              Password
            </label>

            <input
              id="password"
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              className="w-full rounded-lg border border-gray-300 px-3 py-3 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
              placeholder="Enter your password"
            />
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-lg bg-red-50 p-3 text-sm text-red-700"
            >
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-lg bg-primary px-4 py-3 text-sm font-semibold text-white transition hover:bg-primary-2 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {submitting ? 'Signing in...' : 'Sign in'}
          </button>
        </form>

        <p className="mt-6 text-center text-xs text-gray-400">
          Authorised CaseDira staff only.
        </p>
      </section>
    </main>
  )
}

/* ===== SIGN OUT PAGE ===== */

function SignOutPage() {
  const { logout } = useApp()
  const navigate = useNavigate()
  const [working, setWorking] = useState(false)
  const [error, setError] = useState('')

  async function handleLogout() {
    setWorking(true)
    setError('')

    try {
      await logout()
      navigate('/login', { replace: true })
    } catch {
      setError('Sign-out could not be completed. Please try again.')
      setWorking(false)
    }
  }

  return (
    <div className="rounded-xl bg-white p-8">
      <h1 className="text-xl font-semibold text-gray-900">
        Sign out
      </h1>

      <p className="mt-2 text-sm text-gray-500">
        Are you sure you want to end your staff session?
      </p>

      {error && (
        <p role="alert" className="mt-4 text-sm text-red-600">
          {error}
        </p>
      )}

      <button
        type="button"
        onClick={handleLogout}
        disabled={working}
        className="mt-6 rounded-lg bg-primary px-5 py-3 text-sm font-semibold text-white hover:bg-primary-2 disabled:opacity-60"
      >
        {working ? 'Signing out...' : 'Confirm sign out'}
      </button>
    </div>
  )
}

/* ===== ROUTE PAGE SELECTION ===== */

function pageFor(route: AppRoute) {
  switch (route.page) {
    case 'caseList':
      return <Dashboard />

    case 'signedOut':
      return <SignOutPage />

    case 'placeholder':
      return <Placeholder title={route.label} />
  }
}

/* ===== APPLICATION ===== */

function AppRoutes() {
  return (
    <Routes>
      {/* Public login route */}
      <Route path="/login" element={<LoginPage />} />

      {/* Protected staff routes */}
      <Route element={<RequireAuth />}>
        <Route element={<Layout />}>
          {APP_ROUTES.map((route) => (
            <Route
              key={route.path}
              path={route.path}
              element={pageFor(route)}
            />
          ))}
        </Route>
      </Route>

      {/* Unknown routes */}
      <Route
        path="*"
        element={<Navigate to="/" replace />}
      />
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
