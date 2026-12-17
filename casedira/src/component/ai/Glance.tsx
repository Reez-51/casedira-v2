import { Link } from 'react-router-dom'
import { closedPercent, whenText } from '../../caseSignals'
import type { CaseSignals } from '../../hooks/useCaseSignals'
import { formatDate } from '../../format'
import { PATHS } from '../../routes'
import type { CaseOverview } from '../../api'
import ProgressBar from '../ProgressBar'

const tile = 'rounded-[14px] border border-line p-3 hover:border-brand'

export default function Glance({
  signals,
  overview,
  onOpen,
}: {
  signals: CaseSignals
  overview: CaseOverview | null
  onOpen: (caseId: string) => void
}) {
  const { overdueTasks, dueSoonTasks, nextDeadline } = signals
  const pct = overview ? closedPercent(overview.closed, overview.total) : 0

  return (
    <div>
      <h3 className="text-[15px]">At a glance</h3>

      {overview && overview.total > 0 && (
        <div className="mt-3">
          <p className="flex items-baseline justify-between gap-2 text-sm">
            <span>Cases closed</span>
            <span className="font-semibold tabular-nums">
              {overview.closed} of {overview.total}
            </span>
          </p>
          <ProgressBar value={pct} className="mt-2" />
          <p className="text-xs text-mute">{pct}% of your caseload is closed.</p>
        </div>
      )}

      <div className="mt-4 grid grid-cols-2 gap-3">
        <Link to={`${PATHS.tasks}?taskDue=overdue`} className={tile}>
          <span className="block text-xs text-mute">Overdue tasks</span>
          <span className={`mt-1 block text-[24px] font-semibold tabular-nums ${overdueTasks > 0 ? 'text-bad' : ''}`}>
            {overdueTasks}
          </span>
        </Link>
        <Link to={`${PATHS.tasks}?taskDue=week`} className={tile}>
          <span className="block text-xs text-mute">Due in 7 days</span>
          <span className="mt-1 block text-[24px] font-semibold tabular-nums">{dueSoonTasks}</span>
        </Link>
      </div>

      <div className="mt-4 text-sm">
        <p className="text-xs text-mute">Next case deadline</p>
        {nextDeadline ? (
          <button
            type="button"
            onClick={() => onOpen(nextDeadline.id)}
            className="mt-1 block w-full rounded-lg text-left hover:text-brand"
          >
            <span className="block font-semibold">
              {formatDate(nextDeadline.date)}{' '}
              <span className="font-normal text-mute">({whenText(nextDeadline.days)})</span>
            </span>
            <span className="block truncate text-xs text-mute">
              {nextDeadline.reference ? `${nextDeadline.reference} · ` : ''}
              {nextDeadline.title}
            </span>
          </button>
        ) : (
          <p className="mt-1 text-mute">No upcoming deadline to show.</p>
        )}
      </div>
    </div>
  )
}
