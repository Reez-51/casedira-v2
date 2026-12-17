import { useEffect, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { ErrorState, FormError, LoadingState, SuccessNotice } from '../../../component/feedback/StateViews'
import PageHeader from '../../../component/PageHeader'
import { canInviteApplicant } from '../../../forms/applications'
import { useResource } from '../../../hooks/useResource'
import { PATHS, staffUrl } from '../../../routes'
import type { InviteApplicantResult } from '../../../services/applications'
import { applicationsApi } from '../../../services/applicationsApi'
import { useCan } from '../../../state/useCan'
import { backToList } from '../inbox/display'
import { Section } from '../inbox/Section'
import ApplicationDetails from './ApplicationDetails'
import ApplicationReview from './ApplicationReview'
import InviteOutcome from './InviteOutcome'
import InvitePanel from './InvitePanel'

/**
 * One application: what the server knows (`GET /applications/{id}`) on the left, what the person may do
 * about it on the right. Every change asks the server and then loads the application again, so the screen
 * always shows what is really stored.
 */
export default function ApplicationDesk({ id }: { id: string }) {
  const location = useLocation()
  const can = useCan()
  const { data, error, loading, reload } = useResource(`application:${id}`, (signal) => applicationsApi.get(id, signal))

  // What the person last did, in words. A counter makes the same sentence announce itself again.
  const [notice, setNotice] = useState<{ text: string; n: number } | null>(null)
  const [stale, setStale] = useState('')
  const [invited, setInvited] = useState<InviteApplicantResult | null>(null)
  const noticeRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (notice) noticeRef.current?.focus()
  }, [notice])

  // PATCH needs manage_paralegal_applications; inviting also needs onboard_paralegals (and
  // manage_paralegal_focus to assign the focus areas). The server checks all of them.
  const mayReview = can({ all: ['manage_paralegal_applications'] })
  const mayInvite = can({ all: ['manage_paralegal_applications', 'onboard_paralegals'] })
  const mayAssignFocus = can({ all: ['manage_paralegal_focus'] })
  const mayViewStaff = can({ all: ['view_staff'] })

  const changed = (text: string) => {
    setStale('')
    setNotice((prev) => ({ text, n: (prev?.n ?? 0) + 1 }))
    reload()
  }

  const back = backToList(location.state, PATHS.applications)
  // Once an invitation went out from this screen, the panel stays away: after `linked: false` the server may
  // still show the application as not invited, and a second invitation is exactly what must not happen.
  const invitable = data ? canInviteApplicant(data) && !invited : false
  const invitePanelShown = invitable && mayInvite

  return (
    <>
      <Link to={back} className="mt-4 inline-flex min-h-9 items-center gap-1.5 text-sm text-brand underline-offset-2 hover:underline">
        <span aria-hidden="true">←</span> Back to applications
      </Link>

      <PageHeader
        title={data ? `Application ${data.reference}` : 'Application'}
        description={data ? <span className="break-words">{data.full_name}</span> : undefined}
      />

      {!data ? (
        error ? (
          <ErrorState title="This application could not be loaded" message={error} onRetry={reload} />
        ) : (
          <LoadingState label="Loading the application…" />
        )
      ) : (
        <>
          {error && (
            <div className="mb-4">
              <ErrorState title="The latest version could not be loaded" message={error} onRetry={reload} />
            </div>
          )}

          <div className="grid grid-cols-[minmax(0,1fr)_380px] items-start gap-5 tablet:grid-cols-1" aria-busy={loading}>
            <div className="min-w-0 space-y-4">
              <ApplicationDetails application={data} showReview={!mayReview} linkToStaff={mayViewStaff} />
            </div>

            <aside aria-label="Review actions" className="min-w-0 space-y-4">
              {notice && (
                <div ref={noticeRef} tabIndex={-1} className="outline-none">
                  <SuccessNotice key={notice.n}>{notice.text}</SuccessNotice>
                </div>
              )}
              {invited && <InviteOutcome result={invited} application={data} />}
              {!invitePanelShown && <FormError>{stale}</FormError>}

              {mayReview ? (
                <ApplicationReview application={data} busy={loading} onChanged={changed} />
              ) : (
                <Section id="sec-readonly" title="Review">
                  <p className="text-sm text-mute">
                    You can read this application, but changing its stage or the notes needs the permission to manage paralegal applications.
                  </p>
                </Section>
              )}

              {invitable && (
                <Section id="sec-invite" title="Invite as paralegal">
                  {mayInvite ? (
                    <InvitePanel
                      key={data.id}
                      application={data}
                      mayAssignFocus={mayAssignFocus}
                      disabled={loading}
                      onStale={(message) => {
                        setStale(message)
                        reload()
                      }}
                      onInvited={(result) => {
                        setStale('')
                        setNotice(null)
                        setInvited(result)
                        reload()
                      }}
                    />
                  ) : (
                    <p className="text-sm text-mute">
                      Inviting an applicant needs two permissions: to manage paralegal applications and to onboard paralegals. Ask a supervisor.
                    </p>
                  )}
                </Section>
              )}

              {!invitable && !invited && (data.invited_profile_id || data.invited_at) && (
                <Section id="sec-invited" title="Invited">
                  <p className="text-sm">
                    This applicant has been invited to become a paralegal
                    {mayViewStaff && data.invited_profile_id && (
                      <>
                        :{' '}
                        <Link to={staffUrl(data.invited_profile_id)} className="font-semibold text-brand underline-offset-2 hover:underline">
                          open their account
                        </Link>
                      </>
                    )}
                    .
                  </p>
                </Section>
              )}
            </aside>
          </div>
        </>
      )}
    </>
  )
}
