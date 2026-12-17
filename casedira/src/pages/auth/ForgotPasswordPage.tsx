import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { FORGOT_CONFIRMATION, FORGOT_EMAIL_MAX_LENGTH, forgotEmailProblem } from '../../forms/passwordReset'
import { useAction } from '../../hooks/useAction'
import { PATHS } from '../../routes'
import { passwordResetApi } from '../../services/passwordResetApi'
import HumanCheck from '../public/HumanCheck'
import { useHumanCheck } from '../public/useHumanCheck'
import { CardPage } from '../AuthPages'

/**
 * `/forgot-password`: ask for a link to choose a new password (`POST /auth/forgot-password`), in the
 * white sign-in card. No login.
 *
 * The API "always answers the same way, whether or not an account exists for the email (and even when
 * the request is throttled), so it cannot be used to find out who has an account". So this page does
 * the same: once the request is accepted it shows ONE fixed confirmation, written without looking at
 * what the server said, and it never says whether the address has an account. The server's own words
 * are only used for failures that are not about the address (a throttled or unreachable server, a
 * failed security check).
 *
 * The request needs a Turnstile token ("required in production"); it works once, so it is taken at the
 * moment of sending.
 */
export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('')
  const [emailProblem, setEmailProblem] = useState<string | null>(null)
  /** The address a request was made for, once accepted. */
  const [requestedFor, setRequestedFor] = useState<string | null>(null)
  const human = useHumanCheck()

  const request = useAction(async (address: string) => {
    const captcha = await human.take()
    await passwordResetApi.forgotPassword(address, captcha)
    return true
  })

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const problem = forgotEmailProblem(email)
    setEmailProblem(problem)
    if (problem) return
    const done = await request.run(email.trim())
    if (done) setRequestedFor(email.trim())
  }

  if (requestedFor !== null) {
    return (
      <CardPage title="Check your email">
        <p role="status" className="rounded-lg bg-green-50 p-3 text-green-800">
          {FORGOT_CONFIRMATION}
        </p>
        <p>
          The request was made for <strong className="break-all text-gray-700">{requestedFor}</strong>. If that is
          not the address you meant, you can{' '}
          <button
            type="button"
            onClick={() => {
              setRequestedFor(null)
              setEmail('')
            }}
            className="font-semibold text-primary hover:underline"
          >
            try another address
          </button>
          .
        </p>
      </CardPage>
    )
  }

  // A field message from the server (the address) goes on the field; a failed security check is worded here.
  const serverEmail = request.fieldErrors.email
  const captchaFailed = request.fieldErrors.captcha_token
  const banner = captchaFailed
    ? 'The security check did not pass. Wait for it to finish and press the button again.'
    : request.error
  const shownEmailProblem = emailProblem ?? serverEmail ?? null
  const waiting = human.state === 'checking'

  return (
    <>
      <h2 className="text-xl font-semibold text-gray-900">Forgot your password?</h2>
      <p className="mt-1 mb-6 text-sm text-gray-500">
        Enter the email address of your CaseDira staff account. If it has an account, we will email you a link to
        choose a new password.
      </p>

      <form onSubmit={handleSubmit} noValidate className="space-y-5">
        <div>
          <label htmlFor="forgot-email" className="mb-2 block text-sm font-medium text-gray-700">
            Email address
          </label>
          <input
            id="forgot-email"
            type="email"
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            inputMode="email"
            maxLength={FORGOT_EMAIL_MAX_LENGTH}
            value={email}
            disabled={request.pending}
            onChange={(event) => {
              setEmail(event.target.value)
              setEmailProblem(null)
              if (request.error || Object.keys(request.fieldErrors).length > 0) request.reset()
            }}
            aria-invalid={shownEmailProblem ? true : undefined}
            aria-describedby={shownEmailProblem ? 'forgot-email-error' : undefined}
            className={`w-full rounded-lg border px-3 py-3 text-base outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 disabled:opacity-60 ${
              shownEmailProblem ? 'border-red-500' : 'border-gray-300'
            }`}
            placeholder="you@example.com"
          />
          {shownEmailProblem && (
            <p id="forgot-email-error" className="mt-1.5 text-sm text-red-700">
              {shownEmailProblem}
            </p>
          )}
        </div>

        <HumanCheck check={human} onCard />

        {banner && (
          <div role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">
            {banner}
          </div>
        )}

        <button
          type="submit"
          disabled={request.pending || waiting}
          className="w-full rounded-lg bg-primary px-4 py-3 text-sm font-semibold text-white transition hover:bg-primary-2 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {request.pending ? 'Sending...' : waiting ? 'Waiting for the security check...' : 'Send reset link'}
        </button>
      </form>

      <Link to={PATHS.login} className="mt-6 inline-block text-sm font-semibold text-primary hover:underline">
        Back to sign in
      </Link>
    </>
  )
}
