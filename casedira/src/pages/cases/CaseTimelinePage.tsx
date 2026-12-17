import { useEffect, useMemo } from 'react'
import { useParams } from 'react-router-dom'
import EmptyState from '../../component/EmptyState'
import { ErrorState, LoadingState } from '../../component/feedback/StateViews'
import Pagination from '../../component/Pagination'
import { useResource } from '../../hooks/useResource'
import { lastPage, shownRange } from '../../pagination'
import { casesApi } from '../../services/casesApi'
import { useApp } from '../../state/AppContext'
import { useUrlParams } from '../../url'
import { useCaseContext } from './caseContext'
import type { EventContext } from './caseEvents'
import CaseNoteCard from './notes/CaseNoteCard'
import CaseTimelineEntry from './timeline/CaseTimelineEntry'
import { TIMELINE_PAGE_SIZE, caseTimelineParams } from './timeline/caseTimelineParams'

/** The dot on the line: brand for a note (somebody wrote it), grey for something that happened. */
const DOT = 'relative pb-5 pl-5 before:absolute before:top-2 before:-left-[5px] before:size-2.5 before:rounded-full'

/**
 * `/cases/:caseId/timeline`: the notes and the history of the case merged, newest first, a page at a time
 * as the server cuts them (`GET /cases/{id}/timeline`). Notes sit at when they HAPPENED, history entries
 * at when they were recorded. The server merges only the latest 500 of each; when it says `truncated`, the
 * older entries are in the Notes tab and in the case's own history, which is shown here in full.
 */
export default function CaseTimelinePage() {
  const { caseId = '' } = useParams()
  const { caseRecord } = useCaseContext()
  const { focusAreas } = useApp()
  const [{ timelinePage }, setParams] = useUrlParams(caseTimelineParams)

  const timeline = useResource(
    `timeline:${caseId}:${timelinePage}`,
    (signal) => casesApi.timeline(caseId, { page: timelinePage, limit: TIMELINE_PAGE_SIZE }, signal),
    { keepPrevious: true },
  )

  // A page past the end goes to the real last page.
  const pagination = timeline.data?.pagination
  const last = pagination ? lastPage(pagination) : 1
  useEffect(() => {
    if (!timeline.loading && pagination && timelinePage > last) setParams({ timelinePage: last }, { replace: true })
  }, [timeline.loading, pagination, timelinePage, last, setParams])

  // Events name a focus area by id. The areas in use are known; the case's own is too.
  const context = useMemo<EventContext>(
    () => ({
      focusAreaName: (id) =>
        focusAreas.find((area) => area.id === id)?.name ??
        (caseRecord.focus_area?.id === id ? caseRecord.focus_area.name : undefined),
    }),
    [focusAreas, caseRecord.focus_area],
  )

  const items = timeline.data?.items ?? []
  const range = pagination ? shownRange({ page: timelinePage, limit: pagination.limit }, items.length) : null

  return (
    <section aria-labelledby="case-timeline-heading" className="space-y-4">
      <div>
        <h2 id="case-timeline-heading" className="text-[20px]">
          Timeline
        </h2>
        <p className="mt-1 text-sm text-mute">
          Notes and everything that happened to the case, newest first.
          {range && pagination && pagination.total > 0 && (
            <>
              {' '}
              Showing {range.from}–{range.to} of {pagination.total.toLocaleString('en')}.
            </>
          )}
        </p>
      </div>

      {timeline.error && !timeline.data && (
        <ErrorState title="The timeline could not be loaded" message={timeline.error} onRetry={timeline.reload} />
      )}
      {!timeline.data && !timeline.error && <LoadingState label="Loading the timeline…" />}
      {timeline.error && timeline.data && (
        <ErrorState title="The timeline could not be refreshed" message={timeline.error} onRetry={timeline.reload} />
      )}

      {timeline.data && (
        <div aria-busy={timeline.loading} className={timeline.loading ? 'opacity-60 transition-opacity' : 'transition-opacity'}>
          {items.length === 0 ? (
            <EmptyState>
              <p>Nothing has happened on this case yet.</p>
              <p className="mt-1 text-sm">Notes and changes to the case will appear here as they are made.</p>
            </EmptyState>
          ) : (
            <ol className="ml-1.5 border-l-2 border-line">
              {items.map((item) =>
                item.type === 'note' ? (
                  <li key={`note-${item.note.id}`} className={`${DOT} before:bg-primary`}>
                    <CaseNoteCard note={item.note} />
                  </li>
                ) : (
                  <li key={`event-${item.event.id}`} className={`${DOT} before:bg-mute`}>
                    <CaseTimelineEntry event={item.event} at={item.at} context={context} />
                  </li>
                ),
              )}
            </ol>
          )}

          <Pagination
            page={Math.min(timelinePage, last)}
            totalPages={last}
            onChange={(page) => setParams({ timelinePage: page })}
            label="Timeline pages"
          />

          {timeline.data.truncated && (
            <div role="note" className="mt-5 rounded-[14px] border border-warn/40 bg-warn-soft px-4 py-3 text-sm">
              <p>
                <b>Older entries are not on this timeline.</b> It merges the latest 500 notes and the latest 500 changes. Every
                note is in the Notes tab, and the whole history of changes is below.
              </p>
              {caseRecord.events.length > 0 && (
                <details className="mt-3">
                  <summary className="cursor-pointer font-semibold">
                    The whole history of changes ({caseRecord.events.length}, oldest first)
                  </summary>
                  <ol className="mt-3 ml-1.5 border-l-2 border-line">
                    {caseRecord.events.map((event) => (
                      <li key={event.id} className={`${DOT} before:bg-mute`}>
                        <CaseTimelineEntry event={event} at={event.created_at} context={context} />
                      </li>
                    ))}
                  </ol>
                </details>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  )
}
