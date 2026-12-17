import { Link } from 'react-router-dom'
import PageHeader from '../../component/PageHeader'
import Pill from '../../component/Pill'
import { PERMISSIONS } from '../../permissions'
import { permissionLabel } from '../../permissionLabels'
import { PATHS } from '../../routes'
import { useApp } from '../../state/AppContext'
import { titleCase } from '../../format'

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[160px_1fr] gap-3 border-b border-line py-3 text-sm last:border-b-0 phone:grid-cols-1 phone:gap-0.5">
      <dt className="text-mute">{label}</dt>
      <dd className="min-w-0 break-words">{children}</dd>
    </div>
  )
}

/**
 * The signed-in person's own account, as the server reports it (`GET /auth/me`): who they are and what
 * they may do. Nothing here is editable because the documentation has no endpoint for a person to change
 * their own profile; a new password goes through the emailed reset link.
 */
export default function SettingsPage() {
  const { user } = useApp()

  if (!user) return null

  const granted = PERMISSIONS.filter((key) => user.permissions?.[key] === true)
  const notGranted = PERMISSIONS.filter((key) => user.permissions?.[key] !== true)

  return (
    <>
      <PageHeader title="Settings" description="Your account, as the server has it." />

      <section aria-labelledby="account-heading" className="rounded-[16px] border border-line bg-surface p-5">
        <h2 id="account-heading" className="mb-1 text-xl">
          Your account
        </h2>
        <dl>
          <Row label="Name">{user.full_name}</Row>
          <Row label="Email">{user.email}</Row>
          <Row label="Title">{user.title || '—'}</Row>
          <Row label="Role">{titleCase(user.role)}</Row>
          <Row label="Status">
            <Pill tone={user.status === 'active' ? 'ok' : 'w'}>{titleCase(user.status)}</Pill>
          </Row>
        </dl>
      </section>

      <section aria-labelledby="permissions-heading" className="mt-5 rounded-[16px] border border-line bg-surface p-5">
        <h2 id="permissions-heading" className="text-xl">
          What you may do
        </h2>
        <p className="mt-1 mb-3 text-sm text-mute">
          These come from your permissions, not from your title. Only a supervisor with the right to do so can change them.
        </p>

        {granted.length === 0 ? (
          <p className="text-sm text-mute">
            You have no special permissions. You can still see the cases assigned to you and the tasks on them.
          </p>
        ) : (
          <ul className="grid grid-cols-2 gap-x-6 gap-y-1.5 text-sm tablet:grid-cols-1">
            {granted.map((key) => (
              <li key={key} className="flex items-start gap-2">
                <span aria-hidden="true" className="text-ok">✓</span>
                <span>
                  {permissionLabel(key)}
                  <span className="sr-only"> (allowed)</span>
                </span>
              </li>
            ))}
          </ul>
        )}

        {notGranted.length > 0 && granted.length > 0 && (
          <details className="mt-4 text-sm">
            <summary className="cursor-pointer text-mute">Not allowed ({notGranted.length})</summary>
            <ul className="mt-2 grid grid-cols-2 gap-x-6 gap-y-1.5 text-mute tablet:grid-cols-1">
              {notGranted.map((key) => (
                <li key={key} className="flex items-start gap-2">
                  <span aria-hidden="true">–</span>
                  <span>
                    {permissionLabel(key)}
                    <span className="sr-only"> (not allowed)</span>
                  </span>
                </li>
              ))}
            </ul>
          </details>
        )}
      </section>

      <section aria-labelledby="password-heading" className="mt-5 rounded-[16px] border border-line bg-surface p-5">
        <h2 id="password-heading" className="text-xl">
          Your password
        </h2>
        <p className="mt-1 text-sm text-mute">
          To change your password, ask for a reset link by email.{' '}
          <Link to={PATHS.forgotPassword} className="font-medium text-brand underline">
            Send me a reset link
          </Link>
        </p>
      </section>
    </>
  )
}
