import { useRef, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { PasswordChecklist, PasswordField } from '../component/PasswordField'
import { confirmProblem, passwordProblem } from '../forms/password'
import { isPlausibleInviteToken } from '../forms/invite'
import { ApiError, fieldErrors, userMessage } from '../http'
import { PATHS } from '../routes'
import { invitationsApi } from '../services'
import { useApp } from '../state/AppContext'
import { useFragmentToken } from '../state/useFragmentToken'
import { CardPage } from './AuthPages'

/**
 * `/accept-invite#token=...`: the page the backend's invitation email links to. The invited person
 * chooses a password and the account is activated (`POST /auth/accept-invite`).
 *
 * What the API does and does not do, from its document:
 *  - There is no "check this link" endpoint. The only test of a link is trying to use it, so this
 *    page only refuses what could never work (no token, or one of an impossible length) and lets the
 *    server judge the rest.
 *  - An invalid, already-used or expired link is one answer, `400 INVALID_TOKEN`: the API does not say
 *    which, so neither does this page.
 *  - Success is `200 { email, message }` and signs NOBODY in. So the person is sent to the sign-in
 *    page, with their email filled in and a note, and signs in normally.
 *
 * The token is read once from the #fragment and cleared from the address bar (useFragmentToken). It
 * is held in memory only, sent once, and never shown, logged or stored. The password is not kept
 * after the answer, and is never logged.
 *
 * This is a public route. If a staff member happens to be signed in in this browser, the page still
 * works (activating another account does not touch their session) and says so.
 */
export default function AcceptInvitePage() {
  const token = useFragmentToken()
  const { authenticated, authLoading, user, logout } = useApp()
  const navigate = useNavigate()

  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [errors, setErrors] = useState<{ password?: string; confirm?: string }>({})
  const [banner, setBanner] = useState('')
  const [submitting, setSubmitting] = useState(false)
  /**
   * The token the server said is no good (invalid, used or expired). Keyed by the token, so a NEW link
   * pasted into the same tab (a re-sent invitation) is not treated as the old, rejected one.
   */
  const [rejectedToken, setRejectedToken] = useState<string | null>(null)
  const linkRejected = rejectedToken !== null && rejectedToken === token
  /** Set only when a staff member is signed in here: the account that was just activated. */
  const [activatedEmail, setActivatedEmail] = useState<string | null>(null)
  // State is not updated until the next render, so a fast double click needs a flag that is.
  const sending = useRef(false)

  const signedInAs = !authLoading && authenticated && user ? user : null

  if (activatedEmail !== null) {
    return (
      <ActivatedWhileSignedIn
        email={activatedEmail}
        signedInName={signedInAs?.full_name}
        onSignOut={async () => {
          try {
            await logout()
          } catch {
            // The server could not be told, but this browser has let go of the session anyway.
          }
          navigate(PATHS.login, { replace: true, state: { activated: activatedEmail } })
        }}
      />
    )
  }

  if (!isPlausibleInviteToken(token)) {
    return (
      <CardPage title="Accept your invitation">
        <p role="alert" className="text-red-700">
          This link is missing its token or is incomplete. Open the link from your invitation email
          again (use the whole address), or ask the supervisor who invited you to send a new
          invitation.
        </p>
      </CardPage>
    )
  }

  if (linkRejected) {
    return (
      <CardPage title="This invitation can't be used">
        <p role="alert" className="text-red-700">
          The link is invalid, has already been used, or has expired.
        </p>
        <p>
          If you already chose a password, <Link to={PATHS.login} className="font-semibold text-primary hover:underline">sign in</Link>
          {' '}(if you have forgotten it,{' '}
          <Link to={PATHS.forgotPassword} className="font-semibold text-primary hover:underline">reset it</Link>).
          Otherwise ask the supervisor who invited you to resend the invitation: the new link works
          here too.
        </p>
      </CardPage>
    )
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (sending.current || !isPlausibleInviteToken(token)) return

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
      const accepted = await invitationsApi.acceptInvite(token, password)
      // Don't keep it around: it has done its job.
      setPassword('')
      setConfirm('')

      if (authenticated) {
        setActivatedEmail(accepted.email)
      } else {
        navigate(PATHS.login, { replace: true, state: { activated: accepted.email } })
      }
    } catch (error) {
      const fields = fieldErrors(error)

      if ((error instanceof ApiError && error.code === 'INVALID_TOKEN') || fields.token) {
        setRejectedToken(token)
      } else if (fields.new_password) {
        // The server's rule is final: show its words on the field. The token is still unused.
        setErrors({ password: fields.new_password })
      } else {
        // 429, 503, no network, a timeout...: say what happened and keep the form to try again.
        setBanner(userMessage(error, 'We could not activate your account. Try again.'))
      }
    } finally {
      sending.current = false
      setSubmitting(false)
    }
  }

  return (
    <>
      <h2 className="text-xl font-semibold text-gray-900">Accept your invitation</h2>
      <p className="mt-1 mb-6 text-sm text-gray-500">
        Choose a password to activate your CaseDira staff account. You will sign in with it next.
      </p>

      {signedInAs && (
        <div role="status" className="mb-5 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
          You are signed in here as {signedInAs.full_name}. This invitation is for a different
          account. Activating it does not sign you out.
        </div>
      )}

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
          {submitting ? 'Activating...' : 'Activate account'}
        </button>
      </form>

      <Link to={PATHS.login} className="mt-6 inline-block text-sm font-semibold text-primary hover:underline">
        Back to sign in
      </Link>
    </>
  )
}

/** A staff member was signed in when they activated someone else's account (their own, on a shared machine). */
function ActivatedWhileSignedIn({
  email,
  signedInName,
  onSignOut,
}: {
  email: string
  signedInName?: string
  onSignOut: () => Promise<void>
}) {
  const [busy, setBusy] = useState(false)

  return (
    <CardPage title="Account activated">
      <p role="status" className="rounded-lg bg-green-50 p-3 text-green-800">
        {email ? `The account for ${email} is active.` : 'The account is active.'}
      </p>
      <p>
        {signedInName ? `You are still signed in as ${signedInName}. ` : ''}To use the new account,
        sign out and sign in with the password you just chose.
      </p>
      <button
        type="button"
        disabled={busy}
        onClick={async () => {
          setBusy(true)
          try {
            await onSignOut()
          } finally {
            setBusy(false)
          }
        }}
        className="rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-primary-2 disabled:opacity-60"
      >
        {busy ? 'Signing out...' : 'Sign out and sign in'}
      </button>
    </CardPage>
  )
}
