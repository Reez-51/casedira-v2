import { useState } from 'react'
import { Link } from 'react-router-dom'
import Button from '../../component/Button'
import type { LookupForm as LookupValues } from '../../forms/publicLookup'
import { useAction } from '../../hooks/useAction'
import { PATHS } from '../../routes'
import type { PublicStatus } from '../../services/publicSubmissions'
import { publicSubmissionsApi } from '../../services/publicSubmissionsApi'
import LookupForm from './LookupForm'
import StatusCard from './StatusCard'

/**
 * `/submit/status`: a member of the public checks on the case they submitted with the reference and
 * access code they were given (`POST /public/submissions/status`). No login. It is a POST so the
 * codes never appear in a URL or a server log, and this page keeps it that way: they live in the form
 * only. A wrong reference and a wrong code are one and the same answer, so the page cannot (and does
 * not) say which was wrong. Checks are limited to 20 per 15 minutes per address (a `429` says how long
 * to wait).
 */
export default function SubmissionStatusPage() {
  const [status, setStatus] = useState<PublicStatus | null>(null)
  const check = useAction((values: LookupValues) => publicSubmissionsApi.checkStatus(values))

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-[28px] phone:text-[24px]">Check on your case</h1>
        <p className="mt-2 text-mute">
          Enter the reference and access code you were given when you sent your case.
        </p>
      </div>

      {status ? (
        <div className="space-y-4">
          <StatusCard kind="submission" status={status} />
          <Button onClick={() => setStatus(null)}>Check another case</Button>
        </div>
      ) : (
        <>
          <LookupForm
            kind="submission"
            pending={check.pending}
            error={check.error}
            submitLabel="Check my case"
            onEdit={check.reset}
            onSubmit={async (values) => {
              const found = await check.run(values)
              if (found) setStatus(found)
            }}
          />
          <p className="text-sm text-mute">
            An access code cannot be shown again, so keep it safe. Have not sent a case yet?{' '}
            <Link to={PATHS.submit} className="font-medium text-brand hover:underline">
              Send your case
            </Link>
            .
          </p>
        </>
      )}
    </div>
  )
}
