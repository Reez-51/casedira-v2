import { useCallback, useState } from 'react'
import { Link } from 'react-router-dom'
import Button from '../../../component/Button'
import DataTable, { type Column } from '../../../component/DataTable'
import EmptyState from '../../../component/EmptyState'
import { ErrorState, LoadingState } from '../../../component/feedback/StateViews'
import PageHeader from '../../../component/PageHeader'
import Pagination from '../../../component/Pagination'
import {
  TASK_VIEW_LABELS,
  VIEW_PRESETS,
  activeView,
  assigneeLabel,
  filtersHideUndatedTasks,
  taskListFilters,
  type TaskFilters,
  type TaskView,
} from '../../../forms/task'
import { useResource } from '../../../hooks/useResource'
import { lastPage, shownRange } from '../../../pagination'
import { caseUrl } from '../../../routes'
import type { Task } from '../../../services/tasks'
import { tasksApi } from '../../../services/tasksApi'
import { useApp } from '../../../state/AppContext'
import { useCan } from '../../../state/useCan'
import { useUrlParams } from '../../../url'
import CaseNotice from '../../cases/shared/CaseNotice'
import { TaskDueText, TaskKindPill, TaskStatusPill } from '../../cases/tasks/TaskBadges'
import { useLastPageRedirect } from '../../cases/tasks/useLastPageRedirect'
import { useToday } from '../../cases/tasks/useToday'
import TaskDoneButton from './TaskDoneButton'
import TaskFilterBar from './TaskFilterBar'
import { TASKS_PAGE_SIZE, taskListParams } from './taskFilterParams'

/** What an empty list means in each view, so the person knows whether it is good news. */
const EMPTY: Record<TaskView, { title: string; hint: string }> = {
  mine: { title: 'You have no open tasks', hint: 'Tasks given to you in your cases will show here. “All” shows everyone’s.' },
  overdue: { title: 'Nothing overdue', hint: 'No open task is past its due date.' },
  week: { title: 'Nothing due in the next 7 days', hint: 'No open task or date falls between today and a week from today.' },
  all: { title: 'No tasks yet', hint: 'Tasks and dates added to the cases you can see will show here.' },
  done: { title: 'Nothing has been marked done yet', hint: 'Completed tasks will show here.' },
}

/**
 * `/tasks`: the tasks and dates of every case the signed-in person may see (the server decides which).
 * The view buttons are shortcuts over real filters (assigned to, status, due, type, order) that live in
 * the URL. "Overdue" is `status=open` and `due_to` = yesterday: the API never decides what today is, this
 * browser does. The server pages the list; the screen follows it and never re-sorts or re-filters a page.
 */
export default function TasksPage() {
  const { user, refreshOverdue } = useApp()
  const can = useCan()
  const mayEditEveryCase = can({ all: ['edit_cases', 'view_all_cases'] })
  const today = useToday()

  const [values, setValues] = useUrlParams(taskListParams)
  const filters: TaskFilters = {
    assigned: values.taskAssigned,
    status: values.taskStatus,
    due: values.taskDue,
    kind: values.taskKind,
    sort: values.taskSort,
  }
  const page = values.taskPage
  const view = activeView(filters)
  const listFilters = taskListFilters(filters, today)

  const tasks = useResource(
    `tasks:${JSON.stringify(listFilters)}:${page}`,
    (signal) => tasksApi.listAll({ ...listFilters, page, limit: TASKS_PAGE_SIZE }, signal),
    { keepPrevious: true },
  )

  const goToPage = useCallback((next: number) => setValues({ taskPage: next }, { replace: true }), [setValues])
  useLastPageRedirect({
    page,
    // While a page loads, the old one stays on screen: its numbers say nothing about the page asked for.
    settled: !tasks.loading,
    count: tasks.data?.tasks.length,
    totalPages: tasks.data?.pagination.total_pages,
    goTo: goToPage,
  })

  // What just happened, in words: the row it is about leaves the list.
  const [notice, setNotice] = useState('')

  /** A task changed: read the list again, and the overdue count (the sidebar badge) too. */
  function changed(message: string) {
    setNotice(message)
    tasks.reload()
    refreshOverdue()
  }

  /** Any filter change goes back to page 1 in the same update (one history entry, not two). */
  function setFilters(patch: Partial<TaskFilters>) {
    setNotice('')
    setValues({
      ...(patch.assigned !== undefined && { taskAssigned: patch.assigned }),
      ...(patch.status !== undefined && { taskStatus: patch.status }),
      ...(patch.due !== undefined && { taskDue: patch.due }),
      ...(patch.kind !== undefined && { taskKind: patch.kind }),
      ...(patch.sort !== undefined && { taskSort: patch.sort }),
      taskPage: 1,
    })
  }

  const columns: Column<Task>[] = [
    {
      key: 'title',
      header: 'Task',
      primary: true,
      cell: (task) => (
        <div className="min-w-0">
          <p className="font-medium break-words">{task.title}</p>
          {task.description && <p className="mt-0.5 line-clamp-2 text-sm font-normal break-words text-mute">{task.description}</p>}
        </div>
      ),
    },
    { key: 'kind', header: 'Type', cell: (task) => <TaskKindPill kind={task.kind} /> },
    {
      key: 'case',
      header: 'Case',
      cell: (task) => {
        const id = task.case?.id ?? task.caseId
        if (!id) return <span className="text-mute">—</span>
        return (
          <div className="min-w-0">
            <Link to={caseUrl(id)} className="break-words text-brand underline">
              {task.case?.title || 'Open the case'}
            </Link>
            {task.case?.reference && <span className="block text-xs break-all text-mute">{task.case.reference}</span>}
          </div>
        )
      },
    },
    { key: 'due', header: 'Due', cell: (task) => <TaskDueText task={task} today={today} /> },
    { key: 'assignee', header: 'Assigned to', cell: (task) => assigneeLabel(task.assignee, user?.id ?? null) },
    { key: 'status', header: 'Status', cell: (task) => <TaskStatusPill status={task.status} /> },
    {
      key: 'actions',
      header: 'Actions',
      cell: (task) =>
        // The server decides who may change a task: an assigned paralegal, or a supervisor who may edit every case.
        // The list does not say who is on each case, so the button is offered for what is assigned to the person,
        // and to the supervisors with both permissions; a refusal is said in words.
        task.status === 'open' && task.caseId && (task.assignee?.id === user?.id || mayEditEveryCase) ? (
          <TaskDoneButton task={task} onDone={changed} />
        ) : null,
    },
  ]

  const data = tasks.data
  const range = data ? shownRange(data.pagination, data.tasks.length) : null
  const empty = view ? EMPTY[view] : { title: 'No tasks match these filters', hint: 'Try another type, status or date.' }

  return (
    <div>
      <PageHeader title="Tasks" description="Tasks and dates across the cases you can see: hearings, filing deadlines, limitation periods." />

      <TaskFilterBar
        filters={filters}
        view={view}
        onView={(next) => {
          setNotice('')
          const preset = VIEW_PRESETS[next]
          setValues({ taskAssigned: preset.assigned, taskStatus: preset.status, taskDue: preset.due, taskPage: 1 })
        }}
        onChange={setFilters}
      />

      {notice && (
        <div className="mb-4">
          <CaseNotice message={notice} />
        </div>
      )}

      {filtersHideUndatedTasks(filters) && (
        <p className="mb-4 text-sm text-mute">
          Tasks with no due date are not part of this view. Choose “{TASK_VIEW_LABELS.mine}” or “{TASK_VIEW_LABELS.all}” to see them.
        </p>
      )}

      {tasks.error && !data && <ErrorState message={tasks.error} onRetry={tasks.reload} title="The tasks could not be loaded" />}
      {!data && !tasks.error && <LoadingState label="Loading the tasks…" />}

      {data && (
        <>
          {tasks.error && (
            <div className="mb-4">
              <ErrorState message={tasks.error} onRetry={tasks.reload} title="The list may be out of date" />
            </div>
          )}

          {data.tasks.length > 0 && (
            <p role="status" className="mb-3 text-sm text-mute">
              Showing {range?.from}–{range?.to} of {data.pagination.total}
            </p>
          )}

          <DataTable
            caption="Tasks and dates"
            columns={columns}
            rows={data.tasks}
            rowKey={(task) => task.id}
            busy={tasks.loading}
            empty={
              <EmptyState>
                <p className="font-semibold text-ink">{empty.title}</p>
                <p className="mt-1 text-sm">{empty.hint}</p>
                {!view && (
                  <Button className="mt-3" onClick={() => setValues({ ...resetToMine(), taskPage: 1 })}>
                    Show my open tasks
                  </Button>
                )}
              </EmptyState>
            }
          />

          <Pagination
            page={Math.min(page, lastPage(data.pagination))}
            totalPages={data.pagination.total_pages}
            onChange={(next) => setValues({ taskPage: next })}
            label="Tasks pages"
          />
        </>
      )}
    </div>
  )
}

/** The default view: "My open tasks", with the type and the order back to their defaults too. */
function resetToMine() {
  const preset = VIEW_PRESETS.mine
  return { taskAssigned: preset.assigned, taskStatus: preset.status, taskDue: preset.due, taskKind: 'any' as const, taskSort: 'due' as const }
}
