import { useState } from 'react'
import Button from '../../../../component/Button'
import { SuccessNotice } from '../../../../component/feedback/StateViews'
import { statusLabel } from '../../../../forms/staff'
import { useAction } from '../../../../hooks/useAction'
import { staffApi } from '../../../../services/staffApi'
import ConfirmPanel from '../ConfirmPanel'
import Section from '../Section'
import StatusPills from '../StatusPills'
import type { SectionProps } from './types'

/**
 * `PATCH /staff/{id}/status`: suspend or reactivate. Shown only to someone who may (view_staff plus
 * manage_paralegal_status for a paralegal, manage_supervisors for a supervisor; never for yourself or
 * the Director). Suspending cuts off access at once, so it asks first and says what it does.
 */
export default function StatusSection({ member, onChanged }: SectionProps) {
  const [confirming, setConfirming] = useState(false)
  const [done, setDone] = useState('')

  const next = member.status === 'suspended' ? 'active' : member.status === 'active' ? 'suspended' : null
  const change = useAction((status: 'active' | 'suspended') => staffApi.setStatus(member.id, status))

  async function confirm() {
    if (!next) return
    const updated = await change.run(next)
    if (!updated) return // the reason is shown in the panel
    setConfirming(false)
    setDone(next === 'suspended' ? `${updated.fullName} is suspended.` : `${updated.fullName} is active again.`)
    onChanged(updated)
  }

  return (
    <Section id="status" title="Account access" description={<>Currently: <StatusPills member={member} />.</>}>
      {done && !confirming && (
        <div className="mb-3">
          <SuccessNotice>{done}</SuccessNotice>
        </div>
      )}

      {!next && <p className="text-sm text-mute">This account's status ({statusLabel(member.status)}) cannot be changed from here.</p>}

      {next && !confirming && (
        <div className="flex flex-wrap items-center gap-3">
          <Button
            onClick={() => {
              setDone('')
              change.reset()
              setConfirming(true)
            }}
          >
            {next === 'suspended' ? 'Suspend this person…' : 'Reactivate this person…'}
          </Button>
          <p className="min-w-0 text-sm text-mute">
            {next === 'suspended' ? 'Suspending cuts off their access. Nothing is deleted.' : 'They are suspended and cannot sign in.'}
          </p>
        </div>
      )}

      {next && confirming && (
        <ConfirmPanel
          id="status-confirm"
          title={next === 'suspended' ? `Suspend ${member.fullName}?` : `Reactivate ${member.fullName}?`}
          confirmLabel={next === 'suspended' ? `Suspend ${member.fullName}` : `Reactivate ${member.fullName}`}
          pendingLabel={next === 'suspended' ? 'Suspending…' : 'Reactivating…'}
          pending={change.pending}
          error={change.error || change.fieldErrors.status}
          danger={next === 'suspended'}
          onConfirm={confirm}
          onCancel={() => setConfirming(false)}
        >
          {next === 'suspended' ? (
            <>
              <p>
                They are refused on their <b>very next request</b>, even if they are signed in right now, and they cannot sign in or refresh
                their session until you reactivate them.
              </p>
              <p>Nothing is deleted. You can reactivate them at any time.</p>
            </>
          ) : (
            <p>They will be able to sign in and use CaseDira again, with the permissions shown below.</p>
          )}
        </ConfirmPanel>
      )}
    </Section>
  )
}
