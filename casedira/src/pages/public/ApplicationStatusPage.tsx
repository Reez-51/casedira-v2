import { useState } from 'react'
import { Link } from 'react-router-dom'
import Button from '../../component/Button'
import { FormError, SuccessNotice } from '../../component/feedback/StateViews'
import type { LookupForm as LookupValues } from '../../forms/publicLookup'
import { useAction } from '../../hooks/useAction'
import { isApiError } from '../../http'
import { PATHS } from '../../routes'
import type { ApplicationStatus } from '../../services/publicApplications'
import { publicApplicationsApi } from '../../services/publicApplicationsApi'
import LookupForm from './LookupForm'
import StatusCard from './StatusCard'
import WithdrawPanel from './WithdrawPanel'

/** What a successful check holds on to: the answer, and the pair that was typed (for withdrawing). */
interface Found {
  values: LookupValues
  status: ApplicationStatus
}

/**
 * `/apply/status`: an applicant checks on their application and, while it has not been decided, may
 * withdraw it. Both use the reference and access code they were given (`POST /public/applications/status`
 * and `.../withdraw`); no login. They are POSTs so the codes never appear in a URL or a server log, and
 * this page keeps it that way: the pair lives in this component's memory only, and is dropped when the
 * person leaves, checks another application or withdraws. A wrong reference and a wrong code are one and
 * the same answer. The two calls share one limit of 20 per 15 minutes per address.
 *
 * Withdrawing cannot be undone, so it needs an explicit second step. Only an application that has not
 * been decided can be withdrawn (`can_withdraw`; the server says `409` otherwise).
 */
export default function ApplicationStatusPage() {
  const [found, setFound] = useState<Found | null>(null)
  const [confirming, setConfirming] = useState(false)
  const [withdrawnNote, setWithdrawnNote] = useState(false)

  const check = useAction((values: LookupValues) => publicApplicationsApi.checkStatus(values))
  const withdraw = useAction(async (values: LookupValues) => {
    try {
      return await publicApplicationsApi.withdraw(values)
    } catch (error) {
      // 409: it was decided (or withdrawn) in the meantime. Nothing is left to confirm.
      if (isApiError(error) && error.kind === 'conflict') {
        setFound((current) => current && { ...current, status: { ...current.status, canWithdraw: false } })
        setConfirming(false)
      }
      throw error
    }
  })

  async function runCheck(values: LookupValues) {
    const status = await check.run(values)
    if (status) {
      setFound({ values, status })
      setConfirming(false)
    }
  }

  async function confirmWithdraw() {
    if (!found) return
    const done = await withdraw.run(found.values)
    if (done) {
      // Do not ask again (the limit is shared): what the server said it did is what is shown.
      setFound({
        // The access code has done its job.
        values: { reference: found.values.reference, accessCode: '' },
        // The time of the change is not in the answer: show none rather than the old one.
        status: { ...found.status, status: done.status, canWithdraw: false, updatedAt: null },
      })
      setConfirming(false)
      setWithdrawnNote(true)
    }
    // A failure stays in the confirmation panel with the server's sentence (see the 409 case above).
  }

  function startOver() {
    setFound(null)
    setConfirming(false)
    setWithdrawnNote(false)
    check.reset()
    withdraw.reset()
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-[28px] phone:text-[24px]">Check on your application</h1>
        <p className="mt-2 text-mute">
          Enter the reference and access code you were given when you applied. Here you can also withdraw
          your application, as long as it has not been decided.
        </p>
      </div>

      {found ? (
        <div className="space-y-4">
          {withdrawnNote && <SuccessNotice>Your application has been withdrawn.</SuccessNotice>}
          <StatusCard kind="application" status={found.status} />

          {confirming ? (
            <WithdrawPanel
              reference={found.status.reference}
              pending={withdraw.pending}
              error={withdraw.error}
              onConfirm={confirmWithdraw}
              onCancel={() => {
                setConfirming(false)
                withdraw.reset()
              }}
            />
          ) : (
            <>
              {/* After a failed withdrawal the banner stays here, with the server's sentence. */}
              <FormError>{withdraw.error}</FormError>
              <FormError>{check.error}</FormError>
              <div className="flex flex-wrap gap-3">
                {found.status.canWithdraw && (
                  <Button
                    onClick={() => {
                      withdraw.reset()
                      setConfirming(true)
                    }}
                  >
                    Withdraw my application
                  </Button>
                )}
                {found.values.accessCode !== '' && (
                  <Button disabled={check.pending} onClick={() => runCheck(found.values)}>
                    {check.pending ? 'Checking…' : 'Check again'}
                  </Button>
                )}
                <Button onClick={startOver}>Check another application</Button>
              </div>
            </>
          )}
        </div>
      ) : (
        <>
          <LookupForm
            kind="application"
            pending={check.pending}
            error={check.error}
            submitLabel="Check my application"
            onEdit={check.reset}
            onSubmit={runCheck}
          />
          <p className="text-sm text-mute">
            An access code cannot be shown again, so keep it safe. Have not applied yet?{' '}
            <Link to={PATHS.apply} className="font-medium text-brand hover:underline">
              Apply to become a paralegal
            </Link>
            .
          </p>
        </>
      )}
    </div>
  )
}
