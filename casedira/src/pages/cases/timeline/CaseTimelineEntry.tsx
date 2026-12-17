import { formatDateTime } from '../../../format'
import type { CaseEvent } from '../../../services/casesApi'
import { describeEvent, type EventContext } from '../caseEvents'

/**
 * One thing that happened to the case, as a sentence: "Ngozi Eze changed the stage from Open to Closed",
 * the reason or detail under it, and when. History is written by the database and cannot be edited.
 */
export default function CaseTimelineEntry({
  event,
  at,
  context,
}: {
  event: CaseEvent
  /** When it was recorded (the timeline's `at`, or the event's own `created_at`). */
  at: string
  context: EventContext
}) {
  const summary = describeEvent(event, context)
  return (
    <div>
      <p className="break-words">
        <b>{summary.actor}</b> {summary.action}
      </p>
      {summary.note && <p className="mt-0.5 text-sm break-words whitespace-pre-wrap text-mute">{summary.note}</p>}
      <p className="mt-0.5 text-xs text-mute">
        <time dateTime={at}>{formatDateTime(at)}</time>
      </p>
    </div>
  )
}
