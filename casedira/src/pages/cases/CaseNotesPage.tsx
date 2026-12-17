import { useEffect } from 'react'
import { useParams } from 'react-router-dom'
import EmptyState from '../../component/EmptyState'
import { ErrorState, LoadingState } from '../../component/feedback/StateViews'
import { Field } from '../../component/form/Field'
import { inputClass } from '../../component/form/fieldStyle'
import Pagination from '../../component/Pagination'
import { NOTE_KINDS, noteKindName } from '../../forms/case'
import { useResource } from '../../hooks/useResource'
import { lastPage, shownRange } from '../../pagination'
import { casesApi } from '../../services/casesApi'
import { useApp } from '../../state/AppContext'
import { useCan } from '../../state/useCan'
import { useUrlParams } from '../../url'
import { useCaseContext } from './caseContext'
import CaseNoteCard from './notes/CaseNoteCard'
import CaseNoteForm from './notes/CaseNoteForm'
import { NOTES_PAGE_SIZE, NOTE_FILTER_VALUES, caseNotesParams } from './notes/caseNotesParams'

/**
 * `/cases/:caseId/notes`: the notes of the case, newest first (by when each happened), a page at a
 * time as the server cuts them, with an optional filter by kind; and the form to add one.
 *
 * Who may write: "only a paralegal assigned to the case, or a supervisor with `edit_cases` and
 * `view_all_cases`". Everyone who can see the case can read. The form is shown to those who may write,
 * and the others are told why not; the server decides either way and its refusal is shown.
 */
export default function CaseNotesPage() {
  const { caseId = '' } = useParams()
  const { caseRecord } = useCaseContext()
  const { user } = useApp()
  const can = useCan()
  const [{ notesPage, notesKind }, setParams] = useUrlParams(caseNotesParams)

  const assigned = !!user && caseRecord.assignees.some((a) => a.id === user.id)
  const mayWrite = assigned || can({ all: ['edit_cases', 'view_all_cases'] })

  const kind = notesKind === 'all' ? undefined : notesKind
  const notes = useResource(
    `notes:${caseId}:${notesPage}:${notesKind}`,
    (signal) => casesApi.listNotes(caseId, { page: notesPage, limit: NOTES_PAGE_SIZE, kind }, signal),
    { keepPrevious: true },
  )

  // A page past the end (an old link, or notes that cannot be filtered into view) goes to the real last page.
  const pagination = notes.data?.pagination
  const last = pagination ? lastPage(pagination) : 1
  useEffect(() => {
    if (!notes.loading && pagination && notesPage > last) setParams({ notesPage: last }, { replace: true })
  }, [notes.loading, pagination, notesPage, last, setParams])

  const list = notes.data?.notes ?? []
  const range = pagination ? shownRange({ page: notesPage, limit: pagination.limit }, list.length) : null

  return (
    <div className="space-y-5">
      {mayWrite ? (
        <CaseNoteForm
          caseId={caseId}
          onAdded={() => {
            // The new note is the newest: show the first page of everything, whatever was filtered.
            setParams({ notesPage: 1, notesKind: 'all' })
            notes.reload()
          }}
        />
      ) : (
        <p className="rounded-[14px] border border-line bg-soft px-4 py-3 text-sm">
          Only people assigned to this case, and supervisors who can see and edit every case, can add notes. A note can
          never be edited or deleted: it is the legal record of what was done.
        </p>
      )}

      <section aria-labelledby="case-notes-heading" className="space-y-4">
        <div className="flex flex-wrap items-end gap-3">
          <div className="min-w-0">
            <h2 id="case-notes-heading" className="text-[20px]">
              Notes
            </h2>
            {range && pagination && pagination.total > 0 && (
              <p className="mt-1 text-sm text-mute" aria-live="polite">
                Showing {range.from}–{range.to} of {pagination.total.toLocaleString('en')} notes, newest first.
                {kind ? ` Only: ${noteKindName(kind)}.` : ''}
              </p>
            )}
          </div>
          <div className="ml-auto w-full max-w-[260px] phone:ml-0 phone:max-w-none">
            <Field id="notes-kind" label="Show">
              <select
                id="notes-kind"
                value={notesKind}
                onChange={(e) => {
                  const next = e.target.value
                  // A filter change starts from page 1, in the same update (one Back step).
                  setParams({ notesKind: NOTE_FILTER_VALUES.find((v) => v === next) ?? 'all', notesPage: 1 })
                }}
                className={inputClass()}
              >
                <option value="all">All kinds</option>
                {NOTE_KINDS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {noteKindName(o.value)}
                  </option>
                ))}
              </select>
            </Field>
          </div>
        </div>

        {notes.error && !notes.data && <ErrorState title="The notes could not be loaded" message={notes.error} onRetry={notes.reload} />}
        {!notes.data && !notes.error && <LoadingState label="Loading the notes…" />}
        {notes.error && notes.data && (
          <ErrorState title="The notes could not be refreshed" message={notes.error} onRetry={notes.reload} />
        )}

        {notes.data && (
          <div aria-busy={notes.loading} className={notes.loading ? 'opacity-60 transition-opacity' : 'transition-opacity'}>
            {list.length === 0 ? (
              <EmptyState>
                <p>{kind ? 'There are no notes of this kind on this case.' : 'There are no notes on this case yet.'}</p>
                <p className="mt-1 text-sm">
                  {kind
                    ? 'Choose "All kinds" to see the others.'
                    : mayWrite
                      ? 'Write the first one above: what was said, decided or done, and when.'
                      : 'The people working on the case write them as they go.'}
                </p>
              </EmptyState>
            ) : (
              <ul className="space-y-3">
                {list.map((note) => (
                  <li key={note.id}>
                    <CaseNoteCard note={note} />
                  </li>
                ))}
              </ul>
            )}
            <Pagination
              page={Math.min(notesPage, last)}
              totalPages={last}
              onChange={(page) => setParams({ notesPage: page })}
              label="Notes pages"
            />
          </div>
        )}
      </section>
    </div>
  )
}

