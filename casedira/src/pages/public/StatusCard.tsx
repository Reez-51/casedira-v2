import { useEffect, useRef } from 'react'
import { formatDate, titleCase } from '../../format'
import Pill from '../../component/Pill'
import type { PublicStatus } from '../../services/publicSubmissions'
import { statusSentence, statusTone, type StatusKind } from './statusText'

/** The answer of a status check, in words a client understands. Takes focus when it appears. */
export default function StatusCard({ kind, status }: { kind: StatusKind; status: PublicStatus }) {
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    heading.current?.focus()
  }, [])

  return (
    <section aria-labelledby="status-heading" className="space-y-4 rounded-[14px] border border-line p-5 phone:p-4">
      <div className="flex flex-wrap items-center gap-3">
        <h2 id="status-heading" ref={heading} tabIndex={-1} className="text-xl outline-none">
          {titleCase(status.status)}
        </h2>
        <Pill tone={statusTone(status.status)}>{titleCase(status.status)}</Pill>
      </div>
      <p>{statusSentence(kind, status.status)}</p>

      <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-sm">
        <dt className="text-mute">Reference</dt>
        <dd className="font-medium break-all">{status.reference}</dd>
        <dt className="text-mute">Sent on</dt>
        <dd>{formatDate(status.submittedAt)}</dd>
        <dt className="text-mute">Last updated</dt>
        <dd>{formatDate(status.updatedAt)}</dd>
      </dl>

      {status.message && (
        <div className="rounded-[10px] bg-soft p-4">
          <p className="text-sm font-semibold">A note from our team</p>
          <p className="mt-1 break-words whitespace-pre-line">{status.message}</p>
        </div>
      )}
    </section>
  )
}
