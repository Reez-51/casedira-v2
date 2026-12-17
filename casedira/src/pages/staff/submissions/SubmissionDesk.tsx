import { useEffect, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { ErrorState, FormError, LoadingState, SuccessNotice } from '../../../component/feedback/StateViews'
import PageHeader from '../../../component/PageHeader'
import { useResource } from '../../../hooks/useResource'
import { caseUrl, PATHS } from '../../../routes'
import type { ConvertedCase } from '../../../services/submissions'
import { submissionsApi } from '../../../services/submissionsApi'
import { useCan } from '../../../state/useCan'
import { backToList } from '../inbox/display'
import { Section } from '../inbox/Section'
import ConvertPanel from './ConvertPanel'
import SubmissionDetails from './SubmissionDetails'
import SubmissionTriage from './SubmissionTriage'

/**
 * One submission: what the server knows (`GET /submissions/{id}`) on the left, what the person may do
 * about it on the right. Every change asks the server and then loads the submission again, so the screen
 * always shows what is really stored.
 */
export default function SubmissionDesk({ id }: { id: string }) {
  const location = useLocation()
  const can = useCan()
  const { data, error, loading, reload } = useResource(`submission:${id}`, (signal) => submissionsApi.get(id, signal))

  // What the person last did, in words. A counter makes the same sentence announce itself again.
  const [notice, setNotice] = useState<{ text: string; n: number } | null>(null)
  const [stale, setStale] = useState('')
  const [created, setCreated] = useState<ConvertedCase | null>(null)
  const noticeRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (notice) noticeRef.current?.focus()
  }, [notice])

  // PATCH needs manage_case_submissions; converting also needs create_cases. The server checks both.
  const mayTriage = can({ all: ['manage_case_submissions'] })
  const mayConvert = can({ all: ['manage_case_submissions', 'create_cases'] })

  const changed = (text: string) => {
    setStale('')
    setNotice((prev) => ({ text, n: (prev?.n ?? 0) + 1 }))
    reload()
  }

  const back = backToList(location.state, PATHS.submissions)

  return (
    <>
      <Link to={back} className="mt-4 inline-flex min-h-9 items-center gap-1.5 text-sm text-brand underline-offset-2 hover:underline">
        <span aria-hidden="true">←</span> Back to submissions
      </Link>

      <PageHeader
        title={data ? `Submission ${data.reference}` : 'Submission'}
        description={data ? <span className="break-words">{data.title}</span> : undefined}
      />

      {!data ? (
        error ? (
          <ErrorState title="This submission could not be loaded" message={error} onRetry={reload} />
        ) : (
          <LoadingState label="Loading the submission…" />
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
              <SubmissionDetails submission={data} showReview={!mayTriage} />
            </div>

            <aside aria-label="Review actions" className="min-w-0 space-y-4">
              {notice && (
                <div ref={noticeRef} tabIndex={-1} className="outline-none">
                  <SuccessNotice key={notice.n}>{notice.text}</SuccessNotice>
                </div>
              )}
              {created && (
                <SuccessNotice>
                  <b>Case created.</b>{' '}
                  <Link to={caseUrl(created.id)} className="font-semibold text-brand underline-offset-2 hover:underline">
                    Open case {created.reference}
                  </Link>{' '}
                  and assign people to it.
                </SuccessNotice>
              )}
              {/* While the convert panel is on screen it shows the server's sentence itself. */}
              {!(data.status === 'accepted' && mayConvert && !created) && <FormError>{stale}</FormError>}

              {mayTriage ? (
                <SubmissionTriage submission={data} busy={loading} onChanged={changed} />
              ) : (
                <Section id="sec-readonly" title="Review">
                  <p className="text-sm text-mute">
                    You can read this submission, but changing its stage, the conflict check or the notes needs the permission to manage case
                    submissions.
                  </p>
                </Section>
              )}

              {data.status === 'accepted' && !created && (
                <Section id="sec-convert" title="Turn into a case">
                  {mayConvert ? (
                    <ConvertPanel
                      key={data.id}
                      submission={data}
                      disabled={loading}
                      onStale={(message) => {
                        setStale(message)
                        reload()
                      }}
                      onCreated={(made) => {
                        setStale('')
                        setNotice(null)
                        setCreated(made)
                        reload()
                      }}
                    />
                  ) : (
                    <p className="text-sm text-mute">
                      Turning a submission into a case needs two permissions: to manage case submissions and to create cases. Ask a supervisor.
                    </p>
                  )}
                </Section>
              )}

              {data.status === 'converted' && data.case && (
                <Section id="sec-converted" title="Case">
                  <p className="text-sm">
                    This submission was turned into a case:{' '}
                    <Link to={caseUrl(data.case.id)} className="font-semibold text-brand underline-offset-2 hover:underline">
                      {data.case.reference || 'open the case'}
                    </Link>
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
