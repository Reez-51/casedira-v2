import {
  TASK_KINDS,
  TASK_STATUSES,
  type NewTaskBody,
  type TaskKind,
  type TaskListFilters,
  type TaskPatch,
  type TaskStatus,
} from '../forms/task.ts'
import type { HttpClient } from '../http/client.ts'
import {
  enc,
  invalidResponse,
  isRec,
  readOneOf,
  readPageInfo,
  readPerson,
  readString,
  type PageInfo,
  type PersonRef,
} from './caseReaders.ts'

/**
 * Tasks and the dates that matter in a matter. One service for the case's own list and the global one.
 * No React; it takes the HTTP client, so the unit tests drive it with a fake server.
 *
 *   GET   /tasks                       every case you may see ("my tasks", overdue, a calendar); each task says which case
 *   GET   /cases/{id}/tasks            one case's tasks; anyone who may see the case (else 404)
 *   POST  /cases/{id}/tasks            add one (idempotent: send an Idempotency-Key)
 *   PATCH /cases/{id}/tasks/{taskId}   change it, complete it, cancel it or reopen it (there is no DELETE)
 *
 * Adding and changing are "allowed for only a paralegal assigned to the case, or a supervisor with
 * edit_cases AND view_all_cases". Dates are the firm's local calendar date (`due_date`) and time of
 * day (`due_time`) with no time zone; the API never decides what "today" is.
 */

export interface TaskClosed {
  at: string
  by: PersonRef | null
  /** Why, for a cancelled task; `null` for a completed one. */
  reason: string | null
}

export interface TaskCase {
  id: string
  reference: string
  title: string
}

export interface Task {
  id: string
  caseId: string
  kind: TaskKind
  title: string
  description: string | null
  /** `YYYY-MM-DD`, or `null` for a task with no date. */
  dueDate: string | null
  /** `HH:MM`, or `null`. */
  dueTime: string | null
  assignee: PersonRef | null
  status: TaskStatus
  /** `null` while open. */
  closed: TaskClosed | null
  createdBy: PersonRef | null
  createdAt: string
  /** Only `GET /tasks` says which case it is; `null` there if the case could not be read, and always `null` in a case's own list. */
  case: TaskCase | null
}

const DATE = /^\d{4}-\d{2}-\d{2}$/
const TIME = /^([01]\d|2[0-3]):[0-5]\d/

export function parseTask(raw: unknown): Task | null {
  if (!isRec(raw) || typeof raw.id !== 'string' || typeof raw.title !== 'string') return null
  const caseRef: TaskCase | null =
    isRec(raw.case) && typeof raw.case.id === 'string'
      ? { id: raw.case.id, reference: readString(raw.case.reference) ?? '', title: readString(raw.case.title) ?? '' }
      : null
  const closed = isRec(raw.closed)
    ? { at: readString(raw.closed.at) ?? '', by: readPerson(raw.closed.by), reason: readString(raw.closed.reason) }
    : null

  return {
    id: raw.id,
    caseId: readString(raw.case_id) ?? caseRef?.id ?? '',
    kind: readOneOf<TaskKind>(raw.kind, TASK_KINDS) ?? 'task',
    title: raw.title,
    description: readString(raw.description),
    // A value that is not a calendar date is "no date": it is never guessed from, and shown as such.
    dueDate: typeof raw.due_date === 'string' && DATE.test(raw.due_date) ? raw.due_date : null,
    dueTime: typeof raw.due_time === 'string' && TIME.test(raw.due_time) ? raw.due_time.slice(0, 5) : null,
    assignee: readPerson(raw.assignee),
    status: readOneOf<TaskStatus>(raw.status, TASK_STATUSES) ?? 'open',
    closed,
    createdBy: readPerson(raw.created_by),
    createdAt: readString(raw.created_at) ?? '',
    case: caseRef,
  }
}

export interface TaskPage {
  tasks: Task[]
  /** The server's paging: the client follows it and never re-slices a page. */
  pagination: PageInfo
}

function parsePage(data: unknown): TaskPage {
  const list = isRec(data) && Array.isArray(data.tasks) ? data.tasks : null
  if (!list) throw invalidResponse()
  const tasks = list.flatMap((raw) => parseTask(raw) ?? [])
  return { tasks, pagination: readPageInfo(isRec(data) ? data.pagination : undefined, tasks.length) }
}

function taskOf(data: unknown): Task {
  const task = isRec(data) ? parseTask(data.task) : null
  if (!task) throw invalidResponse()
  return task
}

/** The query of both list endpoints: the filters, plus the page. */
export interface TaskQuery extends TaskListFilters {
  page?: number
  limit?: number
}

export function createTasksApi(client: HttpClient) {
  const caseTasks = (caseId: string) => `/cases/${enc(caseId)}/tasks`

  /**
   * Send only what changes. A done or cancelled task cannot be edited until it is reopened (409), and
   * cannot go straight from done to cancelled (409). Cancelling needs `cancel_reason`; no other status may send one.
   */
  async function update(caseId: string, taskId: string, patch: TaskPatch, signal?: AbortSignal): Promise<Task> {
    return taskOf(await client.patch(`${caseTasks(caseId)}/${enc(taskId)}`, patch, { signal }))
  }

  return {
    /** `GET /tasks`. Tasks with no date come last with `sort=due`, and are left out when a date filter is used. */
    async listAll(query: TaskQuery, signal?: AbortSignal): Promise<TaskPage> {
      return parsePage(await client.get('/tasks', { query, signal }))
    },

    /** `GET /cases/{id}/tasks`: same filters and dates. A page past the end is a 200 with an empty list. */
    async listForCase(caseId: string, query: TaskQuery, signal?: AbortSignal): Promise<TaskPage> {
      return parsePage(await client.get(caseTasks(caseId), { query, signal }))
    },

    /** `idempotencyKey`: hold one per form (createIdempotencyKeeper) so a retry after a lost answer adds ONE task. */
    async add(caseId: string, body: NewTaskBody, idempotencyKey: string, signal?: AbortSignal): Promise<Task> {
      return taskOf(await client.post(caseTasks(caseId), body, { idempotencyKey, signal }))
    },

    update,
    complete: (caseId: string, taskId: string, signal?: AbortSignal) => update(caseId, taskId, { status: 'done' }, signal),
    reopen: (caseId: string, taskId: string, signal?: AbortSignal) => update(caseId, taskId, { status: 'open' }, signal),
    cancel: (caseId: string, taskId: string, reason: string, signal?: AbortSignal) =>
      update(caseId, taskId, { status: 'cancelled', cancel_reason: reason }, signal),
  }
}

export type TasksApi = ReturnType<typeof createTasksApi>
