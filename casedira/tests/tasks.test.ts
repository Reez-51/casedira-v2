// Run with: npm test
// The tasks service (the case's list and the global GET /tasks), the task form rules and the filters of
// the Tasks page, against a scripted fake server (no network). Each assertion is something the OpenAPI
// document says about GET /tasks, GET/POST /cases/{id}/tasks and PATCH /cases/{id}/tasks/{taskId}.
import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  EMPTY_TASK_FORM,
  TASK_LIMITS,
  VIEW_PRESETS,
  activeView,
  assigneeLabel,
  assigneeOptions,
  dueText,
  filtersHideUndatedTasks,
  formFromTask,
  isCalendarDate,
  isDueToday,
  isEmptyTaskPatch,
  isOverdue,
  shiftIsoDate,
  taskListFilters,
  validateCancelReason,
  validateNewTask,
  validateTaskEdit,
  type TaskFilters,
  type TaskLike,
} from '../src/forms/task.ts'
import { createHttpClient } from '../src/http/client.ts'
import { ApiError, fieldErrors } from '../src/http/errors.ts'
import { createTasksApi, parseTask } from '../src/services/tasks.ts'

interface Reply {
  status?: number
  json?: unknown
  network?: boolean
}
interface Call {
  url: string
  method: string
  headers: Record<string, string>
  body: string | undefined
}

const ok = (data: unknown, status = 200): Reply => ({ status, json: { success: true, data } })
const fail = (status: number, code: string, message = 'm', details?: unknown): Reply => ({
  status,
  json: { success: false, error: { code, message, ...(details ? { details } : {}) }, timestamp: 'now' },
})

function setup(script: Reply[], fallback: Reply = ok({})) {
  const calls: Call[] = []
  const fetch = async (url: string, init: RequestInit = {}) => {
    calls.push({ url, method: init.method ?? 'GET', headers: { ...(init.headers as Record<string, string>) }, body: init.body as string | undefined })
    const reply = script.shift() ?? fallback
    if (reply.network) throw new TypeError('fetch failed')
    return new Response(reply.json === undefined ? null : JSON.stringify(reply.json), { status: reply.status ?? 200 })
  }
  const http = createHttpClient({ baseUrl: 'https://api.example.test/api/v1', fetch, sleep: async () => {} })
  http.setToken('staff-access-token')
  return { api: createTasksApi(http), calls }
}

const header = (call: Call, name: string) => Object.entries(call.headers).find(([k]) => k.toLowerCase() === name.toLowerCase())?.[1]

const CASE_ID = '4c7e0a1b-2d3f-4a5b-8c6d-7e8f9a0b1c2d'
const TASK_ID = '5d8f1b2c-3e4a-4b6c-9d7e-8f9a0b1c2d3e'
const ME = '7a1c2d3e-4f5a-4b6c-8d7e-9f0a1b2c3d4e'
const KEY = '7d9e2f3a-1b4c-4d5e-8f6a-9b0c1d2e3f4a'
const API = 'https://api.example.test/api/v1'

// The documented example of GET /tasks.
const RAW_TASK = {
  id: TASK_ID,
  case_id: CASE_ID,
  kind: 'hearing',
  title: 'Hearing at the High Court',
  description: 'Courtroom 4. Bring the signed lease.',
  due_date: '2027-03-12',
  due_time: '09:30',
  assignee: { id: ME, full_name: 'Obi Paralegal' },
  status: 'open',
  closed: null,
  created_by: { id: ME, full_name: 'Obi Paralegal' },
  created_at: '2026-12-12T10:15:30.000Z',
  updated_at: '2026-12-12T10:15:30.000Z',
  case: { id: CASE_ID, reference: 'CS-2026-A1B2C3', title: 'Unpaid wages for six months' },
}
const PAGINATION = { page: 1, limit: 20, total: 1, total_pages: 1 }

describe('parseTask', () => {
  it('reads the documented example, dates untouched', () => {
    assert.deepEqual(parseTask(RAW_TASK), {
      id: TASK_ID,
      caseId: CASE_ID,
      kind: 'hearing',
      title: 'Hearing at the High Court',
      description: 'Courtroom 4. Bring the signed lease.',
      dueDate: '2027-03-12',
      dueTime: '09:30',
      assignee: { id: ME, fullName: 'Obi Paralegal' },
      status: 'open',
      closed: null,
      createdBy: { id: ME, fullName: 'Obi Paralegal' },
      createdAt: '2026-12-12T10:15:30.000Z',
      case: { id: CASE_ID, reference: 'CS-2026-A1B2C3', title: 'Unpaid wages for six months' },
    })
  })

  it('a task with no date, no time, nobody assigned and no case still reads (null stays null, it is never dropped)', () => {
    const task = parseTask({ ...RAW_TASK, kind: 'task', due_date: null, due_time: null, assignee: null, case: null })
    assert.equal(task?.dueDate, null)
    assert.equal(task?.dueTime, null)
    assert.equal(task?.assignee, null)
    assert.equal(task?.case, null)
    assert.equal(task?.caseId, CASE_ID)
  })

  it('a date that is not YYYY-MM-DD is "no date", not a guess; a time keeps HH:MM', () => {
    assert.equal(parseTask({ ...RAW_TASK, due_date: '12/03/2027' })?.dueDate, null)
    assert.equal(parseTask({ ...RAW_TASK, due_time: '09:30:00' })?.dueTime, '09:30')
    assert.equal(parseTask({ ...RAW_TASK, due_time: 'soon' })?.dueTime, null)
  })

  it('a closed task says when, by whom and (cancelled) why; unknown kind/status do not break the row', () => {
    const task = parseTask({ ...RAW_TASK, status: 'cancelled', closed: { at: '2026-12-14T09:00:00.000Z', by: { id: ME, full_name: null }, reason: 'Hearing moved' } })
    assert.equal(task?.status, 'cancelled')
    assert.deepEqual(task?.closed, { at: '2026-12-14T09:00:00.000Z', by: { id: ME, fullName: null }, reason: 'Hearing moved' })
    assert.equal(parseTask({ ...RAW_TASK, kind: '??' })?.kind, 'task')
    assert.equal(parseTask({ ...RAW_TASK, id: 5 }), null)
  })
})

describe('listAll  (GET /tasks)', () => {
  it('sends the filters as the documented query and returns the server\'s page untouched', async () => {
    const { api, calls } = setup([ok({ tasks: [RAW_TASK], pagination: PAGINATION })])
    const page = await api.listAll({ status: 'open', assigned_to: 'me', due_to: '2026-12-16', sort: 'due', page: 2, limit: 20 })

    const url = new URL(calls[0].url)
    assert.equal(url.pathname, '/api/v1/tasks')
    assert.equal(calls[0].method, 'GET')
    assert.deepEqual(Object.fromEntries(url.searchParams), { status: 'open', assigned_to: 'me', due_to: '2026-12-16', sort: 'due', page: '2', limit: '20' })
    assert.equal(page.tasks.length, 1)
    assert.deepEqual(page.pagination, PAGINATION)
  })

  it('leaves out filters that are not set', async () => {
    const { api, calls } = setup([ok({ tasks: [], pagination: { page: 1, limit: 20, total: 0, total_pages: 0 } })])
    await api.listAll({ sort: 'newest' })
    assert.equal(calls[0].url, `${API}/tasks?sort=newest`)
  })

  it('keeps the order the server sent (nearest date first, no date last): the client never re-sorts', async () => {
    const dated = { ...RAW_TASK, id: 'a', due_date: '2027-01-01' }
    const undated = { ...RAW_TASK, id: 'b', due_date: null, due_time: null }
    const later = { ...RAW_TASK, id: 'c', due_date: '2027-02-01' }
    const { api } = setup([ok({ tasks: [dated, later, undated], pagination: { ...PAGINATION, total: 3 } })])
    assert.deepEqual((await api.listAll({ sort: 'due' })).tasks.map((t) => t.id), ['a', 'c', 'b'])
  })

  it('a page past the end is a 200 with an empty list and the real total pages', async () => {
    const { api } = setup([ok({ tasks: [], pagination: { page: 9, limit: 20, total: 41, total_pages: 3 } })])
    const page = await api.listAll({ sort: 'due', page: 9 })
    assert.equal(page.tasks.length, 0)
    assert.equal(page.pagination.total_pages, 3)
  })

  it('a missing pagination does not break the list', async () => {
    const { api } = setup([ok({ tasks: [RAW_TASK] })])
    const page = await api.listAll({ sort: 'due' })
    assert.deepEqual(page.pagination, { page: 1, limit: 1, total: 1, total_pages: 1 })
  })

  it('an answer without tasks is an INVALID_RESPONSE', async () => {
    const { api } = setup([ok({ pagination: PAGINATION })])
    await assert.rejects(api.listAll({ sort: 'due' }), (e: ApiError) => e.code === 'INVALID_RESPONSE')
  })
})

describe('listForCase  (GET /cases/{id}/tasks)', () => {
  it('asks for that case\'s tasks with the same filters', async () => {
    const { api, calls } = setup([ok({ tasks: [{ ...RAW_TASK, case: undefined }], pagination: PAGINATION })])
    const page = await api.listForCase(CASE_ID, { status: 'open', kind: 'hearing', sort: 'due', page: 1, limit: 50 })
    const url = new URL(calls[0].url)
    assert.equal(url.pathname, `/api/v1/cases/${CASE_ID}/tasks`)
    assert.deepEqual(Object.fromEntries(url.searchParams), { status: 'open', kind: 'hearing', sort: 'due', page: '1', limit: '50' })
    assert.equal(page.tasks[0].case, null)
  })

  it('404: a case you may not see looks like one that does not exist', async () => {
    const { api } = setup([fail(404, 'NOT_FOUND')])
    await assert.rejects(api.listForCase(CASE_ID, { sort: 'due' }), (e: ApiError) => e.kind === 'not_found')
  })
})

describe('add  (POST /cases/{id}/tasks)', () => {
  it('sends the body and the Idempotency-Key it is given, and returns the task', async () => {
    const { api, calls } = setup([ok({ task: RAW_TASK }, 201)])
    const task = await api.add(CASE_ID, { kind: 'hearing', title: 'Hearing at the High Court', due_date: '2027-03-12', due_time: '09:30', assigned_to: ME }, KEY)
    assert.equal(calls[0].method, 'POST')
    assert.equal(calls[0].url, `${API}/cases/${CASE_ID}/tasks`)
    assert.deepEqual(JSON.parse(calls[0].body ?? ''), { kind: 'hearing', title: 'Hearing at the High Court', due_date: '2027-03-12', due_time: '09:30', assigned_to: ME })
    assert.equal(header(calls[0], 'Idempotency-Key'), KEY)
    assert.equal(task.id, TASK_ID)
  })

  it('a lost answer is retried ONCE with the SAME key: one task, not two', async () => {
    const { api, calls } = setup([{ network: true }, ok({ task: RAW_TASK }, 201)])
    await api.add(CASE_ID, { kind: 'task', title: 'Call the client' }, KEY)
    assert.equal(calls.length, 2)
    assert.equal(header(calls[1], 'Idempotency-Key'), KEY)
  })

  it('400: assigning to somebody who does not work on the case is a field error on assigned_to', async () => {
    const { api } = setup([fail(400, 'VALIDATION_ERROR', 'Validation failed', [{ field: 'assigned_to', message: 'Not on this case' }])])
    await assert.rejects(api.add(CASE_ID, { kind: 'task', title: 'Call the client', assigned_to: ME }, KEY), (e: ApiError) => {
      assert.deepEqual(fieldErrors(e), { assigned_to: 'Not on this case' })
      return true
    })
  })
})

describe('update  (PATCH /cases/{id}/tasks/{taskId})', () => {
  it('complete sends { status: "done" } and nothing else, with no Idempotency-Key', async () => {
    const { api, calls } = setup([ok({ task: { ...RAW_TASK, status: 'done' } })])
    const task = await api.complete(CASE_ID, TASK_ID)
    assert.equal(calls[0].method, 'PATCH')
    assert.equal(calls[0].url, `${API}/cases/${CASE_ID}/tasks/${TASK_ID}`)
    assert.deepEqual(JSON.parse(calls[0].body ?? ''), { status: 'done' })
    assert.equal(header(calls[0], 'Idempotency-Key'), undefined)
    assert.equal(task.status, 'done')
  })

  it('reopen sends { status: "open" }; cancel sends the status WITH its reason', async () => {
    const { api, calls } = setup([ok({ task: RAW_TASK }), ok({ task: { ...RAW_TASK, status: 'cancelled' } })])
    await api.reopen(CASE_ID, TASK_ID)
    await api.cancel(CASE_ID, TASK_ID, 'Hearing moved')
    assert.deepEqual(JSON.parse(calls[0].body ?? ''), { status: 'open' })
    assert.deepEqual(JSON.parse(calls[1].body ?? ''), { status: 'cancelled', cancel_reason: 'Hearing moved' })
  })

  it('update sends exactly the patch, with null to clear', async () => {
    const { api, calls } = setup([ok({ task: RAW_TASK })])
    await api.update(CASE_ID, TASK_ID, { due_date: null, assigned_to: null, title: 'New title' })
    assert.deepEqual(JSON.parse(calls[0].body ?? ''), { due_date: null, assigned_to: null, title: 'New title' })
  })

  it('409: a done or cancelled task cannot be edited until it is reopened, and the server\'s sentence is shown', async () => {
    const { api } = setup([fail(409, 'CONFLICT', 'A closed task cannot be edited until it is reopened')])
    await assert.rejects(api.update(CASE_ID, TASK_ID, { title: 'x y' }), (e: ApiError) => e.kind === 'conflict' && /reopened/.test(e.message))
  })

  it('403 for somebody who is not on the case', async () => {
    const { api } = setup([fail(403, 'INSUFFICIENT_PERMISSIONS')])
    await assert.rejects(api.complete(CASE_ID, TASK_ID), (e: ApiError) => e.kind === 'forbidden')
  })
})

/* ------------------------------------------------------------------ dates */

describe('calendar dates', () => {
  it('shiftIsoDate is calendar arithmetic: month, year and leap-day boundaries, no time zone', () => {
    assert.equal(shiftIsoDate('2026-12-17', -1), '2026-12-16')
    assert.equal(shiftIsoDate('2026-12-31', 1), '2027-01-01')
    assert.equal(shiftIsoDate('2027-01-01', -1), '2026-12-31')
    assert.equal(shiftIsoDate('2028-02-28', 1), '2028-02-29')
    assert.equal(shiftIsoDate('2027-02-28', 1), '2027-03-01')
    assert.equal(shiftIsoDate('2026-03-01', 6), '2026-03-07')
    assert.equal(shiftIsoDate('nonsense', 1), 'nonsense')
  })

  it('isCalendarDate refuses what is not a real date', () => {
    assert.equal(isCalendarDate('2026-12-16'), true)
    assert.equal(isCalendarDate('2028-02-29'), true)
    assert.equal(isCalendarDate('2027-02-29'), false)
    assert.equal(isCalendarDate('2026-13-01'), false)
    assert.equal(isCalendarDate('26-1-1'), false)
  })

  it('overdue = open AND the date is before today; a date of today, a closed task, or no date is not overdue', () => {
    const today = '2026-12-17'
    assert.equal(isOverdue({ status: 'open', dueDate: '2026-12-16' }, today), true)
    assert.equal(isOverdue({ status: 'open', dueDate: '2026-12-17' }, today), false)
    assert.equal(isOverdue({ status: 'open', dueDate: null }, today), false)
    assert.equal(isOverdue({ status: 'done', dueDate: '2026-01-01' }, today), false)
    assert.equal(isOverdue({ status: 'cancelled', dueDate: '2026-01-01' }, today), false)
    assert.equal(isDueToday({ status: 'open', dueDate: '2026-12-17' }, today), true)
  })

  it('dueText shows the date unambiguously, with the time when there is one, and says so when there is no date', () => {
    // The date's wording follows the browser's language ("12 Mar 2027" / "Mar 12, 2027"): always day, month NAME and year.
    assert.match(dueText({ dueDate: '2027-03-12', dueTime: '09:30' }), /^(12 Mar 2027|Mar 12, 2027) at 09:30$/)
    assert.match(dueText({ dueDate: '2027-03-12', dueTime: null }), /^(12 Mar 2027|Mar 12, 2027)$/)
    assert.equal(dueText({ dueDate: null, dueTime: null }), 'No due date')
  })

  it('assigneeLabel: you, a name, "a colleague" when the API hides the name, or nobody', () => {
    assert.equal(assigneeLabel(null, ME), 'Not assigned')
    assert.equal(assigneeLabel({ id: ME, fullName: 'Obi' }, ME), 'You')
    assert.equal(assigneeLabel({ id: 'x', fullName: 'Ada Eze' }, ME), 'Ada Eze')
    assert.equal(assigneeLabel({ id: 'x', fullName: null }, ME), 'A colleague')
  })
})

/* ------------------------------------------------------------- the add/edit forms */

describe('validateNewTask', () => {
  it('a plain task needs only a title of 2 to 200 characters; the date is optional', () => {
    assert.deepEqual(validateNewTask({ ...EMPTY_TASK_FORM, title: '  Call the client  ' }).body, { kind: 'task', title: 'Call the client' })
    assert.ok(validateNewTask({ ...EMPTY_TASK_FORM, title: 'x' }).errors.title)
    assert.ok(validateNewTask({ ...EMPTY_TASK_FORM, title: 'x'.repeat(TASK_LIMITS.titleMax + 1) }).errors.title)
  })

  it('every other kind needs a due date ("those need a due_date")', () => {
    for (const kind of ['hearing', 'filing_deadline', 'limitation', 'meeting', 'other'] as const) {
      assert.ok(validateNewTask({ ...EMPTY_TASK_FORM, kind, title: 'Something' }).errors.due_date, kind)
      assert.deepEqual(validateNewTask({ ...EMPTY_TASK_FORM, kind, title: 'Something', dueDate: '2027-03-12' }).errors, {})
    }
  })

  it('a time needs a date, and must be HH:MM', () => {
    assert.ok(validateNewTask({ ...EMPTY_TASK_FORM, title: 'Call', dueTime: '09:30' }).errors.due_time)
    assert.ok(validateNewTask({ ...EMPTY_TASK_FORM, title: 'Call', dueDate: '2027-03-12', dueTime: '25:00' }).errors.due_time)
    assert.deepEqual(validateNewTask({ ...EMPTY_TASK_FORM, title: 'Call', dueDate: '2027-03-12', dueTime: '09:30' }).body, {
      kind: 'task',
      title: 'Call',
      due_date: '2027-03-12',
      due_time: '09:30',
    })
  })

  it('a date must be real and between 2000-01-01 and 2100-12-31 (the year 0026 is refused)', () => {
    const check = (dueDate: string) => validateNewTask({ ...EMPTY_TASK_FORM, title: 'Call', dueDate }).errors.due_date
    assert.ok(check('0026-03-12'))
    assert.ok(check('1999-12-31'))
    assert.ok(check('2101-01-01'))
    assert.ok(check('2027-02-30'))
    assert.equal(check('2000-01-01'), undefined)
    assert.equal(check('2100-12-31'), undefined)
  })

  it('sends description and assignee only when given', () => {
    const { body } = validateNewTask({ ...EMPTY_TASK_FORM, title: 'Call', description: ' on speaker ', assignedTo: ME })
    assert.deepEqual(body, { kind: 'task', title: 'Call', description: 'on speaker', assigned_to: ME })
    assert.ok(validateNewTask({ ...EMPTY_TASK_FORM, title: 'Call', description: 'x'.repeat(2001) }).errors.description)
  })
})

describe('assigneeOptions', () => {
  const team = [
    { id: 'lead-1', fullName: 'Obi Lead', role: 'lead' as const },
    { id: ME, fullName: 'Obi Paralegal', role: 'support' as const },
    { id: 'sup-1', fullName: null, role: 'support' as const },
  ]

  it('nobody, you, then the people on the case; you are listed once', () => {
    assert.deepEqual(assigneeOptions({ team, userId: ME, current: null }), [
      { value: '', label: 'Not assigned' },
      { value: ME, label: 'You' },
      { value: 'lead-1', label: 'Obi Lead (lead of the case)' },
      { value: 'sup-1', label: 'A colleague' },
    ])
  })

  it('keeps the current assignee even if they are no longer on the case', () => {
    const options = assigneeOptions({ team: [], userId: ME, current: { id: 'gone', fullName: 'Ada Gone' } })
    assert.deepEqual(options.map((o) => o.value), ['', ME, 'gone'])
    assert.equal(options[2].label, 'Ada Gone')
  })

  it('a supervisor with no team still has "You" and "Not assigned"', () => {
    assert.deepEqual(assigneeOptions({ team: [], userId: ME, current: null }).map((o) => o.label), ['Not assigned', 'You'])
  })
})

const SAVED: TaskLike = {
  kind: 'hearing',
  title: 'Hearing at the High Court',
  description: 'Courtroom 4.',
  dueDate: '2027-03-12',
  dueTime: '09:30',
  assignee: { id: ME },
}

describe('validateTaskEdit: only what changed is sent', () => {
  it('nothing changed -> an empty patch', () => {
    const { body } = validateTaskEdit(SAVED, formFromTask(SAVED))
    assert.deepEqual(body, {})
    assert.equal(isEmptyTaskPatch(body!), true)
  })

  it('moving the date and time sends those two', () => {
    const form = { ...formFromTask(SAVED), dueDate: '2027-03-19', dueTime: '14:00' }
    assert.deepEqual(validateTaskEdit(SAVED, form).body, { due_date: '2027-03-19', due_time: '14:00' })
  })

  it('moving only the time sends only the time', () => {
    assert.deepEqual(validateTaskEdit(SAVED, { ...formFromTask(SAVED), dueTime: '11:15' }).body, { due_time: '11:15' })
  })

  it('clearing the time, the description and the assignee sends null for each', () => {
    const form = { ...formFromTask(SAVED), dueTime: '', description: '', assignedTo: '' }
    assert.deepEqual(validateTaskEdit(SAVED, form).body, { due_time: null, description: null, assigned_to: null })
  })

  it('a dated kind cannot lose its date', () => {
    const { body, errors } = validateTaskEdit(SAVED, { ...formFromTask(SAVED), dueDate: '', dueTime: '' })
    assert.equal(body, null)
    assert.ok(errors.due_date)
  })

  it('a plain task may lose its date, and then the time goes with it (the time is not sent)', () => {
    const task: TaskLike = { ...SAVED, kind: 'task' }
    assert.deepEqual(validateTaskEdit(task, { ...formFromTask(task), dueDate: '', dueTime: '' }).body, { due_date: null })
  })

  it('a time left behind when the date is cleared is refused rather than silently dropped', () => {
    const task: TaskLike = { ...SAVED, kind: 'task' }
    assert.ok(validateTaskEdit(task, { ...formFromTask(task), dueDate: '' }).errors.due_time)
  })

  it('turning a plain task into a hearing needs a date', () => {
    const task: TaskLike = { ...SAVED, kind: 'task', dueDate: null, dueTime: null }
    assert.ok(validateTaskEdit(task, { ...formFromTask(task), kind: 'hearing' }).errors.due_date)
    assert.deepEqual(validateTaskEdit(task, { ...formFromTask(task), kind: 'hearing', dueDate: '2027-03-12' }).body, { kind: 'hearing', due_date: '2027-03-12' })
  })

  it('an old title that would not pass today does not block saving something else', () => {
    const old: TaskLike = { ...SAVED, title: 'x' }
    assert.deepEqual(validateTaskEdit(old, { ...formFromTask(old), description: 'new' }).body, { description: 'new' })
  })
})

describe('validateCancelReason: cancelling needs a reason of 2 to 1000 characters', () => {
  it('builds the status change with its reason', () => {
    assert.deepEqual(validateCancelReason('  Hearing moved  ').body, { status: 'cancelled', cancel_reason: 'Hearing moved' })
  })
  it('refuses too short and too long', () => {
    assert.ok(validateCancelReason('x').errors.cancel_reason)
    assert.ok(validateCancelReason('').errors.cancel_reason)
    assert.ok(validateCancelReason('x'.repeat(1001)).errors.cancel_reason)
  })
})

/* ---------------------------------------------------- the filters of the Tasks page */

const TODAY = '2026-12-17'
const base: TaskFilters = { assigned: 'any', status: 'any', due: 'any', kind: 'any', sort: 'due' }

describe('taskListFilters: what each view asks the API for', () => {
  const asQuery = (view: keyof typeof VIEW_PRESETS) => taskListFilters({ ...base, ...VIEW_PRESETS[view] }, TODAY)

  it('"My open tasks": assigned_to=me&status=open, no date filter (so tasks with no date are included)', () => {
    assert.deepEqual(asQuery('mine'), { sort: 'due', status: 'open', assigned_to: 'me' })
  })

  it('"Overdue": status=open and due_to=yesterday (the API never decides what today is)', () => {
    assert.deepEqual(asQuery('overdue'), { sort: 'due', status: 'open', due_to: '2026-12-16' })
  })

  it('"Next 7 days": from today to six days later, open only', () => {
    assert.deepEqual(asQuery('week'), { sort: 'due', status: 'open', due_from: '2026-12-17', due_to: '2026-12-23' })
  })

  it('"All" sends no filter at all; "Done" sends status=done', () => {
    assert.deepEqual(asQuery('all'), { sort: 'due' })
    assert.deepEqual(asQuery('done'), { sort: 'due', status: 'done' })
  })

  it('"Overdue" is always open, whatever the status filter says: a done task with an old date is not overdue', () => {
    assert.equal(taskListFilters({ ...base, due: 'overdue', status: 'done' }, TODAY).status, 'open')
  })

  it('the other filters are added on top: kind, assignee (me or nobody), sort', () => {
    assert.deepEqual(taskListFilters({ ...base, ...VIEW_PRESETS.mine, kind: 'hearing', sort: 'newest' }, TODAY), {
      sort: 'newest',
      status: 'open',
      kind: 'hearing',
      assigned_to: 'me',
    })
    assert.equal(taskListFilters({ ...base, assigned: 'none' }, TODAY).assigned_to, 'none')
  })

  it('works across a year boundary', () => {
    assert.equal(taskListFilters({ ...base, due: 'overdue' }, '2027-01-01').due_to, '2026-12-31')
    assert.equal(taskListFilters({ ...base, due: 'week' }, '2026-12-30').due_to, '2027-01-05')
  })
})

describe('activeView: a view button is lit only when the filters match it exactly', () => {
  it('each preset is its own view', () => {
    for (const view of Object.keys(VIEW_PRESETS) as (keyof typeof VIEW_PRESETS)[]) assert.equal(activeView(VIEW_PRESETS[view]), view)
  })
  it('a custom mix lights none', () => assert.equal(activeView({ assigned: 'none', status: 'open', due: 'any' }), null))
})

describe('undated tasks are never dropped without saying so', () => {
  it('the date filters leave tasks with no date out ("Tasks with no date are left out when a date filter is used"), so the page must say so', () => {
    assert.equal(filtersHideUndatedTasks({ due: 'overdue' }), true)
    assert.equal(filtersHideUndatedTasks({ due: 'week' }), true)
    assert.equal(filtersHideUndatedTasks({ due: 'any' }), false)
  })
})
