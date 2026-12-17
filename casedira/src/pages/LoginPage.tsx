import { useState, type FormEvent } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { AuthShell } from '../component/AuthLayout'
import { PATHS, activatedEmailFrom, passwordResetFrom, returnPathFrom } from '../routes'
import { useApp } from '../state/AppContext'

/**
 * The staff sign-in form. After signing in it returns to the page the person was sent away from
 * (RequireAuth remembers it), or the dashboard. It is a public route and draws its own frame.
 */
export default function LoginPage() {
  const { login, authenticated, authLoading } = useApp()
  const navigate = useNavigate()
  const { state } = useLocation()
  const returnTo = returnPathFrom(state)
  // Sent here by /accept-invite after the account was activated: say so, and fill in the email.
  const activatedEmail = activatedEmailFrom(state)
  // Sent here by /reset-password after the password was changed.
  const passwordWasReset = passwordResetFrom(state)

  const [email, setEmail] = useState(activatedEmail ?? '')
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
    return <Navigate to={returnTo} replace />
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setSubmitting(true)

    try {
      await login(email.trim(), password)
      navigate(returnTo, { replace: true })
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
    <AuthShell>
      <h2 className="text-xl font-semibold text-gray-900">
        Sign in
      </h2>

      <p className="mt-1 mb-6 text-sm text-gray-500">
        Enter your staff account details to continue.
      </p>

      {activatedEmail && (
        <div role="status" className="mb-5 rounded-lg bg-green-50 p-3 text-sm text-green-800">
          Your account is active. Sign in with the password you just chose.
        </div>
      )}

      {passwordWasReset && (
        <div role="status" className="mb-5 rounded-lg bg-green-50 p-3 text-sm text-green-800">
          Your password was changed. Sign in with the new password.
        </div>
      )}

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
            autoFocus={activatedEmail !== null || passwordWasReset}
            required
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            className="w-full rounded-lg border border-gray-300 px-3 py-3 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
            placeholder="Enter your password"
          />
        </div>

        <p className="-mt-2 text-right text-sm">
          <Link to={PATHS.forgotPassword} className="font-medium text-primary hover:underline">
            Forgot your password?
          </Link>
        </p>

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
    </AuthShell>
  )
}
