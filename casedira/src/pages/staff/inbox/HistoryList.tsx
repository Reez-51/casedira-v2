import { formatDateTime } from '../../../format'
import type { HistoryEntry } from './display'

/** What happened to a submission or application, oldest first, as the server recorded it (nobody can edit it). */
export default function HistoryList({ entries }: { entries: readonly HistoryEntry[] }) {
  if (entries.length === 0) return <p className="text-sm text-mute">Nothing has been recorded yet.</p>
  return (
    <ol className="space-y-3.5">
      {entries.map((entry) => (
        <li key={entry.id} className="border-l-2 border-line pl-3.5 text-sm">
          <p className="font-medium break-words">{entry.title}</p>
          <p className="text-xs text-mute">
            {formatDateTime(entry.at)} · by {entry.by}
          </p>
          {entry.reason && (
            <p className="mt-1 break-words whitespace-pre-wrap">
              <span className="text-mute">Reason (internal): </span>
              {entry.reason}
            </p>
          )}
        </li>
      ))}
    </ol>
  )
}
