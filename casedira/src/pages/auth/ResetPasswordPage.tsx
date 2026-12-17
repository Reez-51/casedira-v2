import { useRef, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { PasswordChecklist, PasswordField } from '../../component/PasswordField'
import { isPlausibleResetToken } from '../../forms/passwordReset'
import { confirmProblem, passwordProblem } from '../../forms/password'
import { ApiError, fieldErrors, userMessage } from '../../http'
import { PATHS } from '../../routes'
import { passwordResetApi } from '../../services/passwordResetApi'
import { useApp } from '../../state/AppContext'
import { useFragmentToken } from '../../state/useFragmentToken'
import { CardPage } from '../AuthPages'

/**
 * `/reset-password#token=...`: the page the backend's password-reset email links to. The person
 * chooses a new password (`POST /auth/reset-password`). No login.
 *
 * What the API says, and so what this page does:
 *  - The link works ONCE and expires. There is no "check this link" call, so the page only refuses what
 *    could never work (no token, or one of an impossible length) and lets the server judge the rest.
 *  - A password that breaks the rules is `400 VALIDATION_ERROR` BEFORE the link is used up: the form
 *    stays, the server's words go on the field, and the same link is tried again.
 *  - An invalid, used or expired link is `400 INVALID_TOKEN` (the API does not say which): the page says
 *    so and sends the person to "Forgot password" for a new link.
 *  - On success the person is signed out everywhere and must sign in with the new password: nobody is
 *    signed in by this call, so the page sends them to the sign-in page (router state
 *    `{ passwordReset: true }`).
 *
 * The token is read once from the #fragment and cleared from the address bar (useFragmentToken). It is
 * held in memory only, sent once, and never shown or logged. The password is not kept after the answer.
 */
export default function ResetPasswordPage() {
  const token = useFragmentToken()
  const { authenticated, logout } = useApp()
  const navigate = useNavigate()

  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [errors, setErrors] = useState<{ password?: string; confirm?: string }>({})
  const [banner, setBanner] = useState('')
  const [submitting, setSubmitting] = useState(false)
  /** The token the server said is no good. Keyed by the token, so a NEW link in the same tab is not treated as the old one. */
  const [rejectedToken, setRejectedToken] = useState<string | null>(null)
  // State is not updated until the next render, so a fast double click needs a flag that is.
  const sending = useRef(false)

  if (!isPlausibleResetToken(token)) {
    return (
      <CardPage title="Reset your password">
        <p role="alert" className="text-red-700">
          This link is missing its token or is incomplete. Open the link from your email again (use the whole
          address), or{' '}
          <Link to={PATHS.forgotPassword} className="font-semibold text-primary hover:underline">
            ask for a new one
          </Link>
          .
        </p>
      </CardPage>
    )
  }

  if (rejectedToken !== null && rejectedToken === token) {
    return (
      <CardPage title="This link can't be used">
        <p role="alert" className="text-red-700">
          The link is invalid, has already been used, or has expired.
        </p>
        <p>
          <Link to={PATHS.forgotPassword} className="font-semibold text-primary hover:underline">
            Ask for a new link
          </Link>{' '}
          and use the newest email you receive.
        </p>
      </CardPage>
    )
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (sending.current || !isPlausibleResetToken(token)) return

    const passwordError = passwordProblem(password)
    const confirmError = confirmProblem(password, confirm)
    if (passwordError || confirmError) {
      setErrors({ password: passwordError ?? undefined, confirm: confirmError ?? undefined })
      setBanner('')
      return
    }

    sending.current = true
    setSubmitting(true)
    setErrors({})
    setBanner('')

    try {
      await passwordResetApi.resetPassword(token, password)
      // Don't keep it around: it has done its job.
      setPassword('')
      setConfirm('')
      if (authenticated) {
        // Every session was ended by the server, this browser's included: let go of it here too.
        try {
          await logout()
        } catch {
          // The server could not be told (the session is already gone), but this browser has let go of it.
        }
      }
      navigate(PATHS.login, { replace: true, state: { passwordReset: true } })
    } catch (error) {
      const fields = fieldErrors(error)

      if ((error instanceof ApiError && error.code === 'INVALID_TOKEN') || fields.token) {
        setRejectedToken(token)
      } else if (fields.new_password) {
        // The server's rule is final: show its words on the field. The link is still unused.
        setErrors({ password: fields.new_password })
      } else {
        // 429, 503, no network, a timeout...: say what happened and keep the form to try again.
        setBanner(userMessage(error, 'We could not change your password. Try again.'))
      }
    } finally {
      sending.current = false
      setSubmitting(false)
    }
  }

  return (
    <>
      <h2 className="text-xl font-semibold text-gray-900">Choose a new password</h2>
      <p className="mt-1 mb-6 text-sm text-gray-500">
        Once your new password is saved you will be signed out of CaseDira everywhere, and you sign in again with
        it.
      </p>

      <form onSubmit={handleSubmit} noValidate className="space-y-5">
        <div>
          <PasswordField
            id="new-password"
            label="New password"
            value={password}
            onChange={setPassword}
            error={errors.password}
            describedBy="new-password-rules"
            disabled={submitting}
          />
          <PasswordChecklist id="new-password-rules" password={password} />
        </div>

        <PasswordField
          id="confirm-password"
          label="Confirm password"
          value={confirm}
          onChange={setConfirm}
          error={errors.confirm}
          disabled={submitting}
        />

        {banner && (
          <div role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">
            {banner}
          </div>
        )}

        <button
          type="submit"
          disabled={submitting}
          className="w-full rounded-lg bg-primary px-4 py-3 text-sm font-semibold text-white transition hover:bg-primary-2 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {submitting ? 'Saving...' : 'Save new password'}
        </button>
      </form>

      <Link to={PATHS.login} className="mt-6 inline-block text-sm font-semibold text-primary hover:underline">
        Back to sign in
      </Link>
    </>
  )
}
