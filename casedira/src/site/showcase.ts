/*
 * The sample caseload behind the landing page's picture of the dashboard.
 *
 * It is SAMPLE DATA and the page says so. What is real is how it is worked out: the "needs attention"
 * sentences, the counts and the next deadline come from the very rules the signed-in dashboard uses
 * (`src/caseSignals.ts`), run over these cases. Nothing here is a statistic about real people, and every
 * number on the picture is counted from the list below, never typed in beside it.
 *
 * Pure (no React, no clock): the page passes "today", so the dates always sit the same distance ahead
 * and the sentences never go stale ("Deadline is in 2 days" stays true next month).
 */

import {
  buildAlerts,
  closedPercent,
  daysUntil,
  nextDeadline,
  whenText,
  type CaseAlert,
  type CaseSignal,
  type NextDeadline,
  type TaskSignal,
} from '../caseSignals.ts'
import { shiftIsoDate } from '../forms/task.ts'

export type SampleStatus = 'open' | 'on_hold' | 'closed'

interface SampleCase extends CaseSignal {
  status: SampleStatus
}

/** Twelve sample cases. `soon` is the deadline, in days from today. */
function sampleCases(today: string): SampleCase[] {
  const due = (days: number | null) => (days === null ? null : shiftIsoDate(today, days))
  const make = (
    n: number,
    title: string,
    status: SampleStatus,
    opts: { urgent?: boolean; days?: number | null } = {},
  ): SampleCase => ({
    id: `sample-${n}`,
    reference: `CS-2026-${String(400 + n).padStart(4, '0')}`,
    title,
    status,
    urgent: opts.urgent ?? false,
    safety: false,
    deadlineDate: due(opts.days ?? null),
  })

  return [
    make(1, 'Eviction without notice', 'open', { urgent: true, days: 2 }),
    make(2, 'Unpaid wages claim', 'open', { urgent: true, days: 9 }),
    make(3, 'Boundary dispute', 'open', { days: 5 }),
    make(4, 'Child maintenance enquiry', 'open', { days: 30 }),
    make(5, 'Tenancy deposit refund', 'open', { days: 21 }),
    make(6, 'Land title verification', 'open'),
    make(7, 'Workplace injury compensation', 'open', { days: 45 }),
    make(8, 'Inheritance of a family home', 'on_hold', { days: 60 }),
    make(9, 'Disputed utility bill', 'on_hold'),
    make(10, 'Small claim for unpaid rent', 'closed'),
    make(11, 'Birth certificate request', 'closed'),
    make(12, 'Marriage registration', 'closed'),
  ]
}

/** Open tasks of the sample cases: one overdue and three due this week. */
function sampleTasks(today: string): TaskSignal[] {
  const task = (caseNumber: number, title: string, days: number): TaskSignal => ({
    caseId: `sample-${caseNumber}`,
    title,
    dueDate: shiftIsoDate(today, days),
    case: null,
  })
  return [
    task(2, 'Collect payslips', -3),
    task(1, 'Prepare the court filing', 1),
    task(3, 'Visit the site with the surveyor', 3),
    task(5, 'Request the landlord’s receipts', 4),
  ]
}

export interface Showcase {
  counts: { all: number; open: number; onHold: number; closed: number; urgent: number }
  /** Cases the rules flag, most pressing first, each with the sentences that say why. */
  alerts: CaseAlert[]
  overdueTasks: number
  dueSoonTasks: number
  /** Share of the sample caseload that is closed, 0 to 100. */
  closedPercent: number
  next: NextDeadline | null
  /** "tomorrow", "in 2 days": the next deadline in words. */
  nextText: string
  /** The sample's first open cases, for the caseload cards at the foot of the picture. */
  caseload: { reference: string; title: string; urgent: boolean; deadlineDate: string | null }[]
}

export function buildShowcase(today: string): Showcase {
  const cases = sampleCases(today)
  const tasks = sampleTasks(today)
  const open = cases.filter((c) => c.status === 'open')
  const count = (status: SampleStatus) => cases.filter((c) => c.status === status).length

  const next = nextDeadline(open, today)
  const taskDays = tasks.map((t) => daysUntil(t.dueDate, today) ?? 0)

  return {
    counts: {
      all: cases.length,
      open: count('open'),
      onHold: count('on_hold'),
      closed: count('closed'),
      urgent: cases.filter((c) => c.urgent && c.status !== 'closed').length,
    },
    alerts: buildAlerts(open, tasks, today),
    overdueTasks: taskDays.filter((d) => d < 0).length,
    dueSoonTasks: taskDays.filter((d) => d >= 0).length,
    closedPercent: closedPercent(count('closed'), cases.length),
    next,
    nextText: next ? whenText(next.days) : '',
    caseload: open.slice(0, 3).map((c) => ({ reference: c.reference ?? '', title: c.title, urgent: c.urgent, deadlineDate: c.deadlineDate })),
  }
}
