import { Link } from 'react-router-dom'
import EmptyState from '../../../../component/EmptyState'
import { ErrorState, LoadingState } from '../../../../component/feedback/StateViews'
import { formatDateTime } from '../../../../format'
import { describeHistory } from '../../../../forms/staff'
import { useResource } from '../../../../hooks/useResource'
import { PATHS, staffUrl } from '../../../../routes'
import type { StaffMember } from '../../../../services/staff'
import { staffApi } from '../../../../services/staffApi'
import { withParams } from '../../../../url'
import { textLinkClass } from '../linkStyles'
import Section from '../Section'
import { staffHistoryParams } from '../staffParams'

const RECENT = 8

/** The last few changes to this person (`GET /staff/history?target_id=`), with a link to all of them. Needs view_staff. */
export default function MemberHistory({ member, version }: { member: StaffMember; version: number }) {
  // `version` goes up after every change on the page, so the list shows it (the old list stays meanwhile).
  const { data, error, loading, reload } = useResource(
    `staff-recent-history:${member.id}:${version}`,
    (signal) => staffApi.history({ targetId: member.id, limit: RECENT }, signal),
    { keepPrevious: true },
  )

  let body
  if (!data && loading) {
    body = <LoadingState label="Loading the history…" />
  } else if (!data) {
    body = <ErrorState message={error ?? 'The history could not be loaded.'} onRetry={reload} />
  } else if (data.history.length === 0) {
    body = <EmptyState className="p-5! text-sm">Nothing has been recorded for this person yet.</EmptyState>
  } else {
    body = (
      <ol className="space-y-3">
        {data.history.map((entry) => {
          const text = describeHistory(entry.action, entry.details)
          return (
            <li key={entry.id} className="border-b border-line pb-3 text-sm last:border-b-0 last:pb-0">
              <div className="font-semibold">{text.title}</div>
              {text.lines.map((line) => (
                <div key={line} className="break-words text-mute">
                  {line}
                </div>
              ))}
              <div className="mt-0.5 text-xs text-mute">
                {formatDateTime(entry.createdAt)} ·{' '}
                {entry.actor ? (
                  entry.actor.id === member.id ? (
                    'by themselves'
                  ) : (
                    <>
                      by{' '}
                      <Link to={staffUrl(entry.actor.id)} className={textLinkClass}>
                        {entry.actor.fullName}
                      </Link>
                    </>
                  )
                ) : (
                  'by the technical team or the server'
                )}
              </div>
            </li>
          )
        })}
      </ol>
    )
  }

  return (
    <Section id="history" title="Recent changes" description="What happened to this account, newest first. It is written by the system and cannot be edited.">
      {body}
      <p className="mt-4 flex flex-wrap gap-x-5 gap-y-1 text-sm">
        <Link to={`${PATHS.staffHistory}${withParams('', staffHistoryParams, { histTarget: member.id })}`} className={textLinkClass}>
          Everything that happened to {member.fullName}
        </Link>
        <Link to={`${PATHS.staffHistory}${withParams('', staffHistoryParams, { histActor: member.id })}`} className={textLinkClass}>
          Everything {member.fullName} did
        </Link>
      </p>
    </Section>
  )
}
