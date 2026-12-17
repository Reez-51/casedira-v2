import { formatDate, formatTime } from '../format.ts'
import type { Checked, FieldErrors } from './caseFormErrors.ts'

/*
 * Tasks and the dates that matter in a matter (hearings, filing deadlines, limitation periods).
 * The rules are the OpenAPI document's (`POST /cases/{id}/tasks`, `PATCH /cases/{id}/tasks/{taskId}`,
 * `GET /tasks`); the server checks them again and its `400 VALIDATION_ERROR` details are shown on
 * the fields when it disagrees. Pure, so it is unit-tested.
 *
 * A task's `due_date` is a CALENDAR DATE (the firm's local date, `YYYY-MM-DD`) and `due_time` a time
 * of day (`HH:MM`), neither with a time zone. "Today" is decided by the browser (`todayIso()`), never
 * by the API, and a calendar date is never run through `new Date('2026-12-16')`.
 */

export const TASK_KINDS = ['task', 'hearing', 'filing_deadline', 'limitation', 'meeting', 'other'] as const
export type TaskKind = (typeof TASK_KINDS)[number]

export const TASK_KIND_LABELS: Record<TaskKind, string> = {
  task: 'Task',
  hearing: 'Hearing',
  filing_deadline: 'Filing deadline',
  limitation: 'Limitation date',
  meeting: 'Meeting',
  other: 'Other date',
}

export const TASK_STATUSES = ['open', 'done', 'cancelled'] as const
export type TaskStatus = (typeof TASK_STATUSES)[number]

export const TASK_STATUS_LABELS: Record<TaskStatus, string> = { open: 'Open', done: 'Done', cancelled: 'Cancelled' }

export const TASK_LIMITS = {
  titleMin: 2,
  titleMax: 200,
  descriptionMax: 2000,
  reasonMin: 2,
  reasonMax: 1000,
  /** "A date must be between 2000-01-01 and 2100-12-31 (a typo such as the year 0026 is refused)." */
  firstDate: '2000-01-01',
  lastDate: '2100-12-31',
} as const

/** "Those need a `due_date`": every kind except a plain task is a date that matters in the matter. */
export const isDatedKind = (kind: TaskKind): boolean => kind !== 'task'

/* ------------------------------------------------------------------ dates */

/** A real calendar date written `YYYY-MM-DD` (not 2026-02-31). */
export function isCalendarDate(value: string): boolean {
  const parts = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value)
  if (!parts) return false
  const [year, month, day] = [Number(parts[1]), Number(parts[2]), Number(parts[3])]
  const date = new Date(Date.UTC(year, month - 1, day))
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
}

/** `HH:MM`, 24-hour. */
export const isTimeOfDay = (value: string): boolean => /^([01]\d|2[0-3]):[0-5]\d$/.test(value)

/** The calendar date `days` after (or, negative, before) `iso`. Pure date arithmetic: no time zone, no daylight saving. */
export function shiftIsoDate(iso: string, days: number): string {
  const parts = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso)
  if (!parts) return iso
  const date = new Date(Date.UTC(Number(parts[1]), Number(parts[2]) - 1, Number(parts[3]) + days))
  return `${String(date.getUTCFullYear()).padStart(4, '0')}-${String(date.getUTCMonth() + 1).padStart(2, '0')}-${String(date.getUTCDate()).padStart(2, '0')}`
}

function checkDate(value: string): string | undefined {
  if (!isCalendarDate(value)) return 'Choose a real date.'
  if (value < TASK_LIMITS.firstDate || value > TASK_LIMITS.lastDate) return `Choose a date between ${formatDate(TASK_LIMITS.firstDate)} and ${formatDate(TASK_LIMITS.lastDate)}.`
  return undefined
}

/* ---------------------------------------------------------------- display */

/** What the display rules need from a task. */
export interface TaskDue {
  status: TaskStatus
  dueDate: string | null
  dueTime: string | null
}

/** Open, and its date is before today: the one definition of "overdue" (the sidebar badge counts the same). */
export const isOverdue = (task: Pick<TaskDue, 'status' | 'dueDate'>, today: string): boolean =>
  task.status === 'open' && task.dueDate !== null && task.dueDate < today

export const isDueToday = (task: Pick<TaskDue, 'status' | 'dueDate'>, today: string): boolean =>
  task.status === 'open' && task.dueDate === today

/** "12 Mar 2027 at 09:30", "12 Mar 2027", or "No due date": the date is never left blank or guessed. */
export function dueText(task: Pick<TaskDue, 'dueDate' | 'dueTime'>): string {
  if (!task.dueDate) return 'No due date'
  const time = formatTime(task.dueTime)
  return time ? `${formatDate(task.dueDate)} at ${time}` : formatDate(task.dueDate)
}

/** Who a task is given to. The API sends `full_name: null` when you may not see staff profiles. */
export function assigneeLabel(assignee: { id: string; fullName: string | null } | null, meId: string | null): string {
  if (!assignee) return 'Not assigned'
  if (meId !== null && assignee.id === meId) return 'You'
  return assignee.fullName ?? 'A colleague'
}

export interface AssigneeOption {
  value: string
  label: string
}

/**
 * Who a task can be given to: "somebody who works on this case" (the lead and the assignees), you
 * (a person with the right to add tasks works on it or may edit every case), or nobody. The task's
 * CURRENT assignee is kept in the list even when they are no longer on the case, so editing something
 * else never silently reassigns it. The server decides again and answers 400 on `assigned_to`.
 */
export function assigneeOptions(input: {
  team: readonly { id: string; fullName: string | null; role: 'lead' | 'support' }[]
  userId: string | null
  current: { id: string; fullName: string | null } | null
}): AssigneeOption[] {
  const options: AssigneeOption[] = [{ value: '', label: 'Not assigned' }]
  const seen = new Set<string>([''])
  const add = (value: string, label: string) => {
    if (seen.has(value)) return
    seen.add(value)
    options.push({ value, label })
  }

  if (input.userId) add(input.userId, 'You')
  for (const member of input.team) {
    add(member.id, `${member.fullName ?? 'A colleague'}${member.role === 'lead' ? ' (lead of the case)' : ''}`)
  }
  if (input.current) add(input.current.id, assigneeLabel(input.current, input.userId))
  return options
}

/* ------------------------------------------------------------------ forms */

/** What the add and edit forms hold: all text, as typed. `assignedTo` is a staff id, or '' for nobody. */
export interface TaskForm {
  kind: TaskKind
  title: string
  description: string
  dueDate: string
  dueTime: string
  assignedTo: string
}

export const EMPTY_TASK_FORM: TaskForm = { kind: 'task', title: '', description: '', dueDate: '', dueTime: '', assignedTo: '' }

/** What a task must have for the edit form to start from it. */
export interface TaskLike {
  kind: TaskKind
  title: string
  description: string | null
  dueDate: string | null
  dueTime: string | null
  assignee: { id: string } | null
}

export const formFromTask = (task: TaskLike): TaskForm => ({
  kind: task.kind,
  title: task.title,
  description: task.description ?? '',
  dueDate: task.dueDate ?? '',
  dueTime: formatTime(task.dueTime),
  assignedTo: task.assignee?.id ?? '',
})

export interface NewTaskBody {
  kind: TaskKind
  title: string
  description?: string
  due_date?: string
  due_time?: string
  assigned_to?: string
}

/** `PATCH` body: only what changed; `null` clears description, due date, due time and assignee. */
export interface TaskPatch {
  kind?: TaskKind
  title?: string
  description?: string | null
  due_date?: string | null
  due_time?: string | null
  assigned_to?: string | null
  status?: TaskStatus
  /** Required with `status: 'cancelled'`, refused otherwise. */
  cancel_reason?: string
}

const isKind = (value: string): value is TaskKind => (TASK_KINDS as readonly string[]).includes(value)

function checkTitle(title: string): string | undefined {
  if (title.length < TASK_LIMITS.titleMin) return `Give it a title (at least ${TASK_LIMITS.titleMin} characters).`
  if (title.length > TASK_LIMITS.titleMax) return `Use at most ${TASK_LIMITS.titleMax} characters.`
  return undefined
}

const checkDescription = (text: string): string | undefined =>
  text.length > TASK_LIMITS.descriptionMax ? `Use at most ${TASK_LIMITS.descriptionMax} characters.` : undefined

/** The date and time rules both forms share, for the values the form holds NOW. */
function checkWhen(form: TaskForm, errors: FieldErrors): void {
  const date = form.dueDate.trim()
  const time = form.dueTime.trim()

  if (date) {
    const message = checkDate(date)
    if (message) errors.due_date = message
  } else if (isKind(form.kind) && isDatedKind(form.kind)) {
    // "A dated kind cannot lose its date."
    errors.due_date = 'A date is required for this kind of entry.'
  }

  if (time) {
    if (!date) errors.due_time = 'Choose a date first: a time needs one.'
    else if (!isTimeOfDay(time)) errors.due_time = 'Enter the time as hours and minutes, like 09:30.'
  }
}

/** A new task or date. */
export function validateNewTask(form: TaskForm): Checked<NewTaskBody> {
  const errors: FieldErrors = {}
  if (!isKind(form.kind)) errors.kind = 'Choose what this is.'

  const title = form.title.trim()
  const titleError = checkTitle(title)
  if (titleError) errors.title = titleError
  const description = form.description.trim()
  const descriptionError = checkDescription(description)
  if (descriptionError) errors.description = descriptionError
  checkWhen(form, errors)

  if (Object.keys(errors).length > 0) return { errors, body: null }
  const body: NewTaskBody = { kind: form.kind, title }
  if (description) body.description = description
  if (form.dueDate.trim()) body.due_date = form.dueDate.trim()
  if (form.dueTime.trim()) body.due_time = form.dueTime.trim()
  if (form.assignedTo) body.assigned_to = form.assignedTo
  return { errors, body }
}

/**
 * An edit: ONLY the fields that changed are sent. Emptying description, date, time or assignee sends
 * `null`. Clearing the date also clears the time, so the time is not sent with it. `body` is `{}` when
 * nothing changed (use `isEmptyTaskPatch`). A done or cancelled task cannot be edited until reopened.
 */
export function validateTaskEdit(original: TaskLike, form: TaskForm): Checked<TaskPatch> {
  const errors: FieldErrors = {}
  if (!isKind(form.kind)) errors.kind = 'Choose what this is.'

  const title = form.title.trim()
  const description = form.description.trim()
  const date = form.dueDate.trim()
  const time = form.dueTime.trim()

  const titleError = title !== original.title ? checkTitle(title) : undefined
  if (titleError) errors.title = titleError
  const descriptionError = description !== (original.description ?? '') ? checkDescription(description) : undefined
  if (descriptionError) errors.description = descriptionError
  // The date rules look at the whole picture (a kind that needs a date, a time that needs a date).
  checkWhen(form, errors)

  if (Object.keys(errors).length > 0) return { errors, body: null }

  const patch: TaskPatch = {}
  if (form.kind !== original.kind) patch.kind = form.kind
  if (title !== original.title) patch.title = title
  if (description !== (original.description ?? '')) patch.description = description || null
  if (date !== (original.dueDate ?? '')) patch.due_date = date || null
  // Clearing the date takes the time with it on the server: do not ask for both.
  if (date && time !== formatTime(original.dueTime)) patch.due_time = time || null
  if (form.assignedTo !== (original.assignee?.id ?? '')) patch.assigned_to = form.assignedTo || null
  return { errors, body: patch }
}

export const isEmptyTaskPatch = (patch: object): boolean => Object.keys(patch).length === 0

/** Cancelling needs a reason (2 to 1000 characters); it stays on the record. */
export function validateCancelReason(text: string): Checked<{ status: 'cancelled'; cancel_reason: string }> {
  const reason = text.trim()
  const errors: FieldErrors = {}
  if (reason.length < TASK_LIMITS.reasonMin) errors.cancel_reason = `Say why it is cancelled (at least ${TASK_LIMITS.reasonMin} characters).`
  else if (reason.length > TASK_LIMITS.reasonMax) errors.cancel_reason = `Use at most ${TASK_LIMITS.reasonMax} characters.`
  return Object.keys(errors).length > 0 ? { errors, body: null } : { errors, body: { status: 'cancelled', cancel_reason: reason } }
}

/* ------------------------------------------------- the filters of GET /tasks */

export const TASK_VIEWS = ['mine', 'overdue', 'week', 'all', 'done'] as const
export type TaskView = (typeof TASK_VIEWS)[number]

export const TASK_VIEW_LABELS: Record<TaskView, string> = {
  mine: 'My open tasks',
  overdue: 'Overdue',
  week: 'Next 7 days',
  all: 'All',
  done: 'Done',
}

/** The filters as the page holds them (they live in the URL). `any` means "do not filter". */
export interface TaskFilters {
  assigned: 'me' | 'none' | 'any'
  status: TaskStatus | 'any'
  /** `overdue`: open and before today. `week`: from today up to six days after (seven days). */
  due: 'any' | 'overdue' | 'week'
  kind: TaskKind | 'any'
  sort: 'due' | 'newest'
}

/** The view buttons are shortcuts: each one just sets these three filters. */
export const VIEW_PRESETS: Record<TaskView, Pick<TaskFilters, 'assigned' | 'status' | 'due'>> = {
  mine: { assigned: 'me', status: 'open', due: 'any' },
  overdue: { assigned: 'any', status: 'open', due: 'overdue' },
  week: { assigned: 'any', status: 'open', due: 'week' },
  all: { assigned: 'any', status: 'any', due: 'any' },
  done: { assigned: 'any', status: 'done', due: 'any' },
}

/** The view whose shortcut matches the filters exactly, or `null` for a custom mix. */
export function activeView(filters: Pick<TaskFilters, 'assigned' | 'status' | 'due'>): TaskView | null {
  return (
    TASK_VIEWS.find((view) => {
      const preset = VIEW_PRESETS[view]
      return preset.assigned === filters.assigned && preset.status === filters.status && preset.due === filters.due
    }) ?? null
  )
}

/** The query of `GET /tasks`, without paging. `today` is the browser's calendar date: the API never decides it. */
export interface TaskListFilters {
  status?: TaskStatus
  kind?: TaskKind
  assigned_to?: 'me' | 'none'
  due_from?: string
  due_to?: string
  sort: 'due' | 'newest'
}

export function taskListFilters(filters: TaskFilters, today: string): TaskListFilters {
  const query: TaskListFilters = { sort: filters.sort }
  // "Overdue" means open AND late: a done task with an old date is not.
  const status = filters.due === 'overdue' ? 'open' : filters.status
  if (status !== 'any') query.status = status
  if (filters.kind !== 'any') query.kind = filters.kind
  if (filters.assigned !== 'any') query.assigned_to = filters.assigned
  // For overdue the API says: send `status=open` and `due_to=` yesterday.
  if (filters.due === 'overdue') query.due_to = shiftIsoDate(today, -1)
  if (filters.due === 'week') {
    query.due_from = today
    query.due_to = shiftIsoDate(today, 6)
  }
  return query
}

/** The API leaves tasks with no date out when a date filter is used: the screen has to say so. */
export const filtersHideUndatedTasks = (filters: Pick<TaskFilters, 'due'>): boolean => filters.due !== 'any'
