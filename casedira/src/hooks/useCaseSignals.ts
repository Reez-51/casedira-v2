import { useState } from 'react'
import { api, type Case } from '../api'
import { ApiError } from '../http'
import {
  buildAlerts,
  nextDeadline,
  taskWindows,
  type CaseAlert,
  type CaseSignal,
  type NextDeadline,
  type TaskSignal,
} from '../caseSignals'
import { todayIso } from '../format'
import { tasksApi } from '../services/tasksApi'
import { useResource, type Resource } from './useResource'

/** How many open cases each of the two server-ordered lists reads. Small on purpose: this is a glance, not a report. */
const CASE_SAMPLE = 20
/** How many tasks of each kind are read for the reasons (the totals come from the server, whatever this is). */
const TASK_SAMPLE = 50

export interface CaseSignals {
  alerts: CaseAlert[]
  /** The server's count of my open tasks that are late / due in the next 7 days (`pagination.total`). */
  overdueTasks: number
  dueSoonTasks: number
  nextDeadline: NextDeadline | null
}

const toCaseSignal = (c: Case): CaseSignal => ({
  id: c.id,
  reference: c.reference,
  title: c.issue,
  clientName: c.client,
  urgent: !!c.urgent,
  safety: !!c.safetyConcern,
  deadlineDate: c.deadlineDate ?? null,
})

/**
 * What needs attention, read from the person's own data (see `caseSignals.ts`: fixed rules, not AI).
 *
 * Four read-only requests, independent of the case list's page, search and category, so the card is the
 * same whatever the list below is showing:
 *   GET /cases  open, sort=priority   (safety first, then urgent)
 *   GET /cases  open, sort=deadline   (nearest deadline first)
 *   GET /tasks  mine, open, due up to yesterday   (late)
 *   GET /tasks  mine, open, due today through +6  (this week)
 * "Today" is this browser's calendar date; the API never decides it.
 */
export function useCaseSignals(): Resource<CaseSignals> {
  const [today] = useState(() => todayIso())

  return useResource(`caseSignals:${today}`, async (signal) => {
    try {
      return await read(today, signal)
    } catch (error) {
      // An API error already has a sentence fit to show. Anything else is a reply this screen could not
      // read: say that, rather than showing the person a programming error.
      if (error instanceof ApiError) throw error
      throw new Error('The server sent something this screen could not read. Try again in a moment.', { cause: error })
    }
  })
}

async function read(today: string, signal: AbortSignal): Promise<CaseSignals> {
  const { overdueTo, soonFrom, soonTo } = taskWindows(today)
  const mine = { assigned_to: 'me', status: 'open', sort: 'due', limit: TASK_SAMPLE } as const

  const [byPriority, byDeadline, late, soon] = await Promise.all([
    api.casesPage({ status: 'open', sort: 'priority', limit: CASE_SAMPLE }, signal),
    api.casesPage({ status: 'open', sort: 'deadline', limit: CASE_SAMPLE }, signal),
    tasksApi.listAll({ ...mine, due_to: overdueTo }, signal),
    tasksApi.listAll({ ...mine, due_from: soonFrom, due_to: soonTo }, signal),
  ])

  const cases = [...byPriority.cases, ...byDeadline.cases].map(toCaseSignal)
  const tasks: TaskSignal[] = [...late.tasks, ...soon.tasks].map((t) => ({
    caseId: t.caseId,
    title: t.title,
    dueDate: t.dueDate,
    case: t.case ? { reference: t.case.reference, title: t.case.title } : null,
  }))

  return {
    alerts: buildAlerts(cases, tasks, today),
    overdueTasks: late.pagination.total,
    dueSoonTasks: soon.pagination.total,
    nextDeadline: nextDeadline(cases, today),
  }
}
