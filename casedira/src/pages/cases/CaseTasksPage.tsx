import { useCallback, useState } from 'react'
import { useParams } from 'react-router-dom'
import Button from '../../component/Button'
import EmptyState from '../../component/EmptyState'
import { ErrorState, LoadingState } from '../../component/feedback/StateViews'
import { Field } from '../../component/form/Field'
import { inputClass } from '../../component/form/fieldStyle'
import Pagination from '../../component/Pagination'
import { TASK_KINDS, TASK_KIND_LABELS, TASK_STATUS_LABELS, type TaskKind, type TaskStatus } from '../../forms/task'
import { useResource } from '../../hooks/useResource'
import { lastPage, shownRange } from '../../pagination'
import { tasksApi } from '../../services/tasksApi'
import { useApp } from '../../state/AppContext'
import { useUrlParams } from '../../url'
import { useCaseWriteAccess } from './caseAccess/useCaseWriteAccess'
import CaseNotice from './shared/CaseNotice'
import { CASE_TASKS_PAGE_SIZE, caseTaskParams } from './tasks/caseTaskParams'
import TaskForm from './tasks/TaskForm'
import TaskItem from './tasks/TaskItem'
import { useLastPageRedirect } from './tasks/useLastPageRedirect'
import { useToday } from './tasks/useToday'

const STATUS_TABS = ['open', 'done', 'cancelled', 'any'] as const

const EMPTY_TEXT: Record<(typeof STATUS_TABS)[number], string> = {
  open: 'Nothing is open. Tasks and dates still to do show here.',
  done: 'Nothing has been marked done yet.',
  cancelled: 'Nothing has been cancelled.',
  any: 'No tasks or dates yet.',
}

/**
 * `/cases/:caseId/tasks`: the case's tasks and the dates that matter in the matter (hearings, filing
 * deadlines, limitation periods, meetings), one list, nearest date first and tasks with no date last
 * (the server's order: the page never re-sorts). Anyone who may see the case reads it; adding, changing,
 * completing, cancelling and reopening are for "a paralegal assigned to the case, or a supervisor with
 * edit_cases and view_all_cases" (the server enforces it). Anything that can change the overdue count
 * (a status, a date, an assignee) asks the app to count again, so the sidebar badge stays true.
 */
export default function CaseTasksPage() {
  const { caseId = '' } = useParams()
  const { refreshOverdue } = useApp()
  const { access, mayWrite, team, userId } = useCaseWriteAccess(caseId, { needTeam: true })
  const today = useToday()

  const [{ caseTaskStatus: status, caseTaskKind: kind, caseTaskPage: page }, setFilters] = useUrlParams(caseTaskParams)

  const tasks = useResource(
    `case-tasks:${caseId}:${status}:${kind}:${page}`,
    (signal) =>
      tasksApi.listForCase(
        caseId,
        {
          status: status === 'any' ? undefined : (status as TaskStatus),
          kind: kind === 'any' ? undefined : (kind as TaskKind),
          sort: 'due',
          page,
          limit: CASE_TASKS_PAGE_SIZE,
        },
        signal,
      ),
    { keepPrevious: true },
  )

  const goToPage = useCallback((next: number) => setFilters({ caseTaskPage: next }, { replace: true }), [setFilters])
  useLastPageRedirect({
    page,
    // While a page loads, the old one stays on screen: its numbers say nothing about the page asked for.
    settled: !tasks.loading,
    count: tasks.data?.tasks.length,
    totalPages: tasks.data?.pagination.total_pages,
    goTo: goToPage,
  })

  const [adding, setAdding] = useState(false)
  const [notice, setNotice] = useState('')

  function closeAdd() {
    setAdding(false)
    requestAnimationFrame(() => document.getElementById('case-tasks-add')?.focus())
  }

  /** Something changed: read the list again, and the overdue count (the sidebar badge) too. */
  function changed(message: string) {
    setNotice(message)
    tasks.reload()
    refreshOverdue()
  }

  const data = tasks.data
  const range = data ? shownRange(data.pagination, data.tasks.length) : null

  return (
    <section aria-labelledby="case-tasks-heading" className="space-y-4">
      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-0">
          <h2 id="case-tasks-heading" className="text-[22px]">
            Tasks and dates
          </h2>
          <p className="mt-1 text-sm text-mute">
            Work to do, and the dates that matter: hearings, filing deadlines, limitation periods. Nearest date first; tasks with no date come last.
          </p>
        </div>
        {mayWrite && !adding && (
          <Button
            id="case-tasks-add"
            variant="primary"
            className="ml-auto phone:ml-0 phone:w-full"
            onClick={() => {
              setNotice('')
              setAdding(true)
            }}
          >
            Add a task or date
          </Button>
        )}
      </div>

      {notice && <CaseNotice message={notice} />}

      {adding && (
        <div className="rounded-[16px] border border-primary bg-surface p-5 phone:p-4">
          <h3 className="mb-4 text-lg font-semibold">Add a task or date</h3>
          <TaskForm
            caseId={caseId}
            team={team}
            userId={userId}
            onCancel={closeAdd}
            onSaved={(saved) => {
              closeAdd()
              if (!saved) return
              // A new task is open: say where it is if the list is showing something else.
              const hidden = status === 'done' || status === 'cancelled'
              changed(`Added “${saved.title}”.${hidden ? ' It is open: choose “Open” to see it.' : ''}`)
            }}
          />
        </div>
      )}

      {access === 'denied' && (
        <p className="text-sm text-mute">
          You can read the tasks. Only people assigned to this case, and supervisors who can edit every case, can add or change them.
        </p>
      )}

      <div className="flex flex-wrap items-end gap-3">
        <div role="group" aria-label="Show tasks that are" className="flex flex-wrap gap-2">
          {STATUS_TABS.map((tab) => (
            <button
              key={tab}
              type="button"
              aria-pressed={status === tab}
              onClick={() => setFilters({ caseTaskStatus: tab, caseTaskPage: 1 })}
              className="rounded-full border border-mute/50 bg-surface px-4 py-1.5 text-sm hover:border-brand aria-pressed:border-primary aria-pressed:bg-primary aria-pressed:font-semibold aria-pressed:text-white"
            >
              {tab === 'any' ? 'All' : TASK_STATUS_LABELS[tab]}
            </button>
          ))}
        </div>
        <div className="ml-auto w-56 phone:ml-0 phone:w-full">
          <Field id="case-tasks-kind" label="Type">
            <select
              id="case-tasks-kind"
              value={kind}
              onChange={(e) => setFilters({ caseTaskKind: e.target.value as typeof kind, caseTaskPage: 1 })}
              className={inputClass()}
            >
              <option value="any">All types</option>
              {TASK_KINDS.map((k) => (
                <option key={k} value={k}>
                  {TASK_KIND_LABELS[k]}
                </option>
              ))}
            </select>
          </Field>
        </div>
      </div>

      {tasks.error && !data && <ErrorState message={tasks.error} onRetry={tasks.reload} title="The tasks could not be loaded" />}
      {!data && !tasks.error && <LoadingState label="Loading the tasks…" />}

      {data && (
        <>
          {tasks.error && <ErrorState message={tasks.error} onRetry={tasks.reload} title="The list may be out of date" />}

          {data.tasks.length === 0 ? (
            <EmptyState>
              <p className="font-semibold text-ink">{kind === 'any' ? EMPTY_TEXT[status] : 'Nothing of this type matches.'}</p>
              {mayWrite && status === 'open' && kind === 'any' && <p className="mt-1 text-sm">Use “Add a task or date” to put the first one on the case.</p>}
            </EmptyState>
          ) : (
            <>
              <p role="status" className="text-sm text-mute">
                Showing {range?.from}–{range?.to} of {data.pagination.total}
              </p>
              <ul aria-label="Tasks and dates" aria-busy={tasks.loading} className={`space-y-3 transition-opacity ${tasks.loading ? 'opacity-60' : ''}`}>
                {data.tasks.map((task) => (
                  <TaskItem key={task.id} caseId={caseId} task={task} today={today} canChange={mayWrite} team={team} userId={userId} onChanged={changed} />
                ))}
              </ul>
              <Pagination
                page={Math.min(page, lastPage(data.pagination))}
                totalPages={data.pagination.total_pages}
                onChange={(next) => setFilters({ caseTaskPage: next })}
                label="Tasks pages"
              />
            </>
          )}
        </>
      )}
    </section>
  )
}
