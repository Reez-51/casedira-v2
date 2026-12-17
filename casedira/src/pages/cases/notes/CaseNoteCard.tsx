import Pill from '../../../component/Pill'
import { formatDateTime } from '../../../format'
import { noteKindName } from '../../../forms/case'
import type { CaseNote } from '../../../services/casesApi'
import { personLabel } from '../caseEvents'

/** "Written later" only matters when a note was added well after what it describes (a call last week). */
const LATE_MS = 5 * 60 * 1000
const wasWrittenLater = (note: CaseNote) => {
  const happened = Date.parse(note.occurred_at)
  const written = Date.parse(note.created_at)
  return Number.isFinite(happened) && Number.isFinite(written) && Math.abs(written - happened) > LATE_MS
}

/**
 * One note, as the legal record it is: what kind, when it happened, the words exactly as written, who
 * wrote it and when. The words are plain text with their line breaks (never HTML). There is no edit and
 * no delete: the API does not allow either, for anyone.
 */
export default function CaseNoteCard({ note }: { note: CaseNote }) {
  return (
    <article className="rounded-[16px] border border-line bg-surface p-4">
      <header className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <Pill tone="">{noteKindName(note.kind)}</Pill>
        <time dateTime={note.occurred_at} className="text-sm text-mute">
          {formatDateTime(note.occurred_at)}
        </time>
      </header>
      <p className="mt-2 break-words whitespace-pre-wrap">{note.body}</p>
      <p className="mt-2 text-xs text-mute">
        Written by {note.author ? personLabel(note.author) : 'an unknown author'}
        {wasWrittenLater(note) && <> on {formatDateTime(note.created_at)}</>}
      </p>
    </article>
  )
}
