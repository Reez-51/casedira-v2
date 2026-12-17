/*
 * What needs attention in a caseload, worked out from the person's OWN cases and tasks by fixed rules.
 *
 * THIS IS NOT AI. Nothing here is generated, guessed or sent anywhere: every flag is a documented
 * field (`is_urgent`, `safety_concern`, `deadline_date`, a task's `due_date`) compared with today's
 * date, and every flag carries the sentence that says why. The dashboard's assistant card shows these
 * as "Needs attention" and "At a glance" and says plainly that they are counted, not written by AI.
 * The AI service (src/ai) is a separate seam: this file never calls it.
 *
 * Pure (no React, no clock, no network) so it is unit-tested. "Today" is passed in: the browser decides
 * it (`todayIso()`), never the API, and a calendar date is never run through `new Date('2026-12-16')`.
 */

import { shiftIsoDate } from './forms/task.ts'

/** A date counts as "soon" from today through today + 6: the same 7 days as the Tasks screen's "This week". */
export const SOON_DAYS = 7

export type ReasonKind = 'safety' | 'urgent' | 'deadline_passed' | 'deadline_soon' | 'task_overdue' | 'task_soon'
export type Severity = 'high' | 'medium'

export interface AlertReason {
  kind: ReasonKind
  severity: Severity
  /** The sentence shown to the person: why this case is flagged. */
  text: string
}

/** The few fields of a case the rules read. */
export interface CaseSignal {
  id: string
  reference?: string
  title: string
  clientName?: string
  urgent: boolean
  safety: boolean
  /** `YYYY-MM-DD` or `null`. */
  deadlineDate: string | null
}

/** The few fields of a task the rules read. `case` is what `GET /tasks` embeds. */
export interface TaskSignal {
  caseId: string
  title: string
  /** `YYYY-MM-DD` or `null`. */
  dueDate: string | null
  case: { reference: string; title: string } | null
}

export interface CaseAlert {
  id: string
  reference: string
  title: string
  clientName?: string
  severity: Severity
  /** Higher = more pressing. Only used to order the list. */
  score: number
  /** Always at least one: a case with no reason is not an alert. */
  reasons: AlertReason[]
}

const DATE = /^(\d{4})-(\d{2})-(\d{2})$/

/** Whole days from `today` to `date` (negative = in the past), or `null` when either is not a calendar date. */
export function daysUntil(date: string | null | undefined, today: string): number | null {
  const a = date ? DATE.exec(date) : null
  const b = DATE.exec(today)
  if (!a || !b) return null
  const from = Date.UTC(Number(b[1]), Number(b[2]) - 1, Number(b[3]))
  const to = Date.UTC(Number(a[1]), Number(a[2]) - 1, Number(a[3]))
  if (Number.isNaN(from) || Number.isNaN(to)) return null
  return Math.round((to - from) / 86_400_000)
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`

/** "today", "tomorrow", "in 4 days". */
export function whenText(days: number): string {
  if (days === 0) return 'today'
  if (days === 1) return 'tomorrow'
  return `in ${plural(days, 'day')}`
}

/** A user-typed title can be 200 characters: keep the sentence readable. */
export function clip(text: string, max = 60): string {
  const t = text.trim().replace(/\s+/g, ' ')
  return t.length <= max ? t : `${t.slice(0, max - 1).trimEnd()}…`
}

const SCORES = {
  safety: 1000,
  urgent: 600,
  deadlinePassed: 500,
  taskOverdue: 450,
  deadlineVerySoon: 400,
  deadlineSoon: 200,
  taskSoon: 150,
} as const

const lateBonus = (daysLate: number) => Math.min(Math.max(daysLate, 0), 60)

function taskReasons(tasks: TaskSignal[], today: string): { reasons: AlertReason[]; score: number } {
  const dated = tasks.flatMap((t) => {
    const d = daysUntil(t.dueDate, today)
    return d === null ? [] : [{ task: t, days: d }]
  })
  const overdue = dated.filter((t) => t.days < 0).sort((a, b) => a.days - b.days)
  const soon = dated.filter((t) => t.days >= 0 && t.days < SOON_DAYS).sort((a, b) => a.days - b.days)

  const reasons: AlertReason[] = []
  let score = 0

  if (overdue.length > 0) {
    const worst = overdue[0]
    const late = -worst.days
    reasons.push({
      kind: 'task_overdue',
      severity: 'high',
      text:
        overdue.length === 1
          ? `Overdue task: “${clip(worst.task.title)}”, ${plural(late, 'day')} late`
          : `${overdue.length} overdue tasks, the oldest ${plural(late, 'day')} late`,
    })
    score += SCORES.taskOverdue + lateBonus(late)
  }

  if (soon.length > 0) {
    const first = soon[0]
    reasons.push({
      kind: 'task_soon',
      severity: 'medium',
      text:
        soon.length === 1
          ? `Task due ${whenText(first.days)}: “${clip(first.task.title)}”`
          : `${soon.length} tasks due this week, the first ${whenText(first.days)}`,
    })
    score += SCORES.taskSoon - first.days
  }

  return { reasons, score }
}

/**
 * Cases that need attention, most pressing first.
 *
 * `cases` are open cases the server already ordered (by priority and by deadline); `tasks` are the
 * person's open tasks that are overdue or due this week. A case is flagged only when a rule applies, and
 * every rule that applies is listed, so the person sees all the reasons, not just the top one. A case
 * known only through a task (it was not in `cases`) is still flagged for that task.
 */
export function buildAlerts(cases: CaseSignal[], tasks: TaskSignal[], today: string): CaseAlert[] {
  const byId = new Map<string, CaseSignal>()
  for (const c of cases) if (!byId.has(c.id)) byId.set(c.id, c)

  const tasksByCase = new Map<string, TaskSignal[]>()
  for (const t of tasks) {
    if (!t.caseId) continue
    tasksByCase.set(t.caseId, [...(tasksByCase.get(t.caseId) ?? []), t])
    if (!byId.has(t.caseId) && t.case) {
      byId.set(t.caseId, {
        id: t.caseId,
        reference: t.case.reference,
        title: t.case.title,
        urgent: false,
        safety: false,
        deadlineDate: null,
      })
    }
  }

  const alerts: CaseAlert[] = []

  for (const c of byId.values()) {
    const reasons: AlertReason[] = []
    let score = 0

    if (c.safety) {
      reasons.push({ kind: 'safety', severity: 'high', text: 'Safety concern flagged' })
      score += SCORES.safety
    }
    if (c.urgent) {
      reasons.push({ kind: 'urgent', severity: 'high', text: 'Marked urgent' })
      score += SCORES.urgent
    }

    const days = daysUntil(c.deadlineDate, today)
    if (days !== null && days < 0) {
      reasons.push({ kind: 'deadline_passed', severity: 'high', text: `Deadline passed ${plural(-days, 'day')} ago` })
      score += SCORES.deadlinePassed + lateBonus(-days)
    } else if (days !== null && days < SOON_DAYS) {
      const veryClose = days <= 1
      reasons.push({
        kind: 'deadline_soon',
        severity: veryClose ? 'high' : 'medium',
        text: days === 0 ? 'Deadline is today' : `Deadline is ${whenText(days)}`,
      })
      score += (veryClose ? SCORES.deadlineVerySoon : SCORES.deadlineSoon) - days
    }

    const fromTasks = taskReasons(tasksByCase.get(c.id) ?? [], today)
    reasons.push(...fromTasks.reasons)
    score += fromTasks.score

    if (reasons.length === 0) continue
    alerts.push({
      id: c.id,
      reference: c.reference ?? '',
      title: c.title,
      clientName: c.clientName,
      severity: reasons.some((r) => r.severity === 'high') ? 'high' : 'medium',
      score,
      reasons,
    })
  }

  return alerts.sort((a, b) => b.score - a.score || a.reference.localeCompare(b.reference) || a.id.localeCompare(b.id))
}

export interface NextDeadline {
  id: string
  reference: string
  title: string
  date: string
  days: number
}

/** The nearest deadline today or later, among open cases. Deadlines already passed are alerts, not "next". */
export function nextDeadline(cases: CaseSignal[], today: string): NextDeadline | null {
  let best: NextDeadline | null = null
  for (const c of cases) {
    const days = daysUntil(c.deadlineDate, today)
    if (days === null || days < 0 || !c.deadlineDate) continue
    if (!best || days < best.days) best = { id: c.id, reference: c.reference ?? '', title: c.title, date: c.deadlineDate, days }
  }
  return best
}

/** Whole-number share of cases that are closed (0 when there are none). */
export function closedPercent(closed: number, total: number): number {
  if (!Number.isFinite(closed) || !Number.isFinite(total) || total <= 0) return 0
  return Math.max(0, Math.min(100, Math.round((closed / total) * 100)))
}

/** The query dates for the two task lists the card reads: overdue = up to yesterday, soon = today through today + 6. */
export function taskWindows(today: string): { overdueTo: string; soonFrom: string; soonTo: string } {
  return { overdueTo: shiftIsoDate(today, -1), soonFrom: today, soonTo: shiftIsoDate(today, SOON_DAYS - 1) }
}
