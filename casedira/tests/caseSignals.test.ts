import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  SOON_DAYS,
  buildAlerts,
  clip,
  closedPercent,
  daysUntil,
  nextDeadline,
  taskWindows,
  whenText,
  type CaseSignal,
  type TaskSignal,
} from '../src/caseSignals.ts'

const TODAY = '2026-12-17'

const c = (over: Partial<CaseSignal> & { id: string }): CaseSignal => ({
  reference: `NM-${over.id}`,
  title: `Case ${over.id}`,
  urgent: false,
  safety: false,
  deadlineDate: null,
  ...over,
})

const t = (over: Partial<TaskSignal> & { caseId: string }): TaskSignal => ({
  title: 'Call the clerk',
  dueDate: null,
  case: null,
  ...over,
})

test('daysUntil counts whole calendar days and never shifts by timezone', () => {
  assert.equal(daysUntil('2026-12-17', TODAY), 0)
  assert.equal(daysUntil('2026-12-18', TODAY), 1)
  assert.equal(daysUntil('2026-12-10', TODAY), -7)
  assert.equal(daysUntil('2027-01-01', TODAY), 15)
  // across a month and a leap day
  assert.equal(daysUntil('2028-03-01', '2028-02-28'), 2)
})

test('daysUntil returns null for anything that is not a calendar date', () => {
  for (const bad of [null, undefined, '', 'tomorrow', '2026-12-17T00:00:00Z', '17/12/2026', '2026-13-45x']) {
    assert.equal(daysUntil(bad as string | null, TODAY), null)
  }
  assert.equal(daysUntil('2026-12-17', 'today'), null)
})

test('whenText and clip', () => {
  assert.equal(whenText(0), 'today')
  assert.equal(whenText(1), 'tomorrow')
  assert.equal(whenText(4), 'in 4 days')
  assert.equal(clip('  a   b  '), 'a b')
  assert.equal(clip('x'.repeat(100), 10), `${'x'.repeat(9)}…`)
})

test('a case with no rule applying is not flagged', () => {
  assert.deepEqual(buildAlerts([c({ id: '1' }), c({ id: '2', deadlineDate: '2027-02-01' })], [], TODAY), [])
  assert.deepEqual(buildAlerts([], [], TODAY), [])
})

test('safety and urgent are flagged with their own reason, safety first', () => {
  const alerts = buildAlerts([c({ id: 'u', urgent: true }), c({ id: 's', safety: true })], [], TODAY)
  assert.deepEqual(alerts.map((a) => a.id), ['s', 'u'])
  assert.deepEqual(alerts[0].reasons.map((r) => r.text), ['Safety concern flagged'])
  assert.deepEqual(alerts[1].reasons.map((r) => r.text), ['Marked urgent'])
  assert.ok(alerts.every((a) => a.severity === 'high'))
})

test('every reason that applies is listed, and more reasons rank higher', () => {
  const alerts = buildAlerts(
    [c({ id: 'a', urgent: true }), c({ id: 'b', urgent: true, deadlineDate: '2026-12-15' })],
    [],
    TODAY,
  )
  assert.equal(alerts[0].id, 'b')
  assert.deepEqual(alerts[0].reasons.map((r) => r.kind), ['urgent', 'deadline_passed'])
  assert.equal(alerts[0].reasons[1].text, 'Deadline passed 2 days ago')
})

test('deadline windows: passed, today, tomorrow, within the week, beyond it', () => {
  const [passed, today, tomorrow, week, beyond] = ['2026-12-16', '2026-12-17', '2026-12-18', '2026-12-23', '2026-12-24'].map(
    (d, i) => buildAlerts([c({ id: String(i), deadlineDate: d })], [], TODAY)[0],
  )
  assert.equal(passed.reasons[0].text, 'Deadline passed 1 day ago')
  assert.equal(passed.severity, 'high')
  assert.equal(today.reasons[0].text, 'Deadline is today')
  assert.equal(today.severity, 'high')
  assert.equal(tomorrow.reasons[0].text, 'Deadline is tomorrow')
  assert.equal(week.reasons[0].text, 'Deadline is in 6 days') // the 7th day counted: today + 6
  assert.equal(week.severity, 'medium')
  assert.equal(beyond, undefined) // today + 7 is outside the 7-day window
  assert.equal(SOON_DAYS, 7)
})

test('the further past a deadline, the higher it ranks (capped), and a missing deadline never flags', () => {
  const alerts = buildAlerts(
    [c({ id: 'old', deadlineDate: '2026-11-01' }), c({ id: 'new', deadlineDate: '2026-12-16' }), c({ id: 'none' })],
    [],
    TODAY,
  )
  assert.deepEqual(alerts.map((a) => a.id), ['old', 'new'])
})

test('overdue tasks: one names the task and how late, several say how many', () => {
  const one = buildAlerts([c({ id: '1' })], [t({ caseId: '1', dueDate: '2026-12-12', title: 'File the form' })], TODAY)[0]
  assert.equal(one.reasons[0].text, 'Overdue task: “File the form”, 5 days late')
  assert.equal(one.severity, 'high')

  const many = buildAlerts(
    [c({ id: '1' })],
    [t({ caseId: '1', dueDate: '2026-12-15' }), t({ caseId: '1', dueDate: '2026-12-10' }), t({ caseId: '1', dueDate: '2026-12-16' })],
    TODAY,
  )[0]
  assert.equal(many.reasons[0].text, '3 overdue tasks, the oldest 7 days late')
})

test('tasks due this week are a medium reason; tasks with no usable date are ignored', () => {
  const soon = buildAlerts([c({ id: '1' })], [t({ caseId: '1', dueDate: '2026-12-19', title: 'Meet client' })], TODAY)[0]
  assert.equal(soon.reasons[0].text, 'Task due in 2 days: “Meet client”')
  assert.equal(soon.severity, 'medium')

  const several = buildAlerts([c({ id: '1' })], [t({ caseId: '1', dueDate: '2026-12-18' }), t({ caseId: '1', dueDate: '2026-12-20' })], TODAY)[0]
  assert.equal(several.reasons[0].text, '2 tasks due this week, the first tomorrow')

  assert.deepEqual(buildAlerts([c({ id: '1' })], [t({ caseId: '1', dueDate: null }), t({ caseId: '1', dueDate: 'soon' })], TODAY), [])
  assert.deepEqual(buildAlerts([c({ id: '1' })], [t({ caseId: '1', dueDate: '2027-03-01' })], TODAY), [])
})

test('a case known only through its task is flagged for that task, with the case the task embeds', () => {
  const alerts = buildAlerts(
    [],
    [t({ caseId: 'x', dueDate: '2026-12-10', case: { reference: 'NM-9', title: 'Eviction notice' } }), t({ caseId: '', dueDate: '2026-12-10' })],
    TODAY,
  )
  assert.equal(alerts.length, 1)
  assert.equal(alerts[0].reference, 'NM-9')
  assert.equal(alerts[0].title, 'Eviction notice')
  assert.equal(alerts[0].clientName, undefined)
})

test('the same case in both server lists is flagged once', () => {
  const same = c({ id: '1', urgent: true })
  assert.equal(buildAlerts([same, { ...same }], [], TODAY).length, 1)
})

test('a long task title is clipped inside the sentence', () => {
  const [a] = buildAlerts([c({ id: '1' })], [t({ caseId: '1', dueDate: '2026-12-10', title: 'x'.repeat(200) })], TODAY)
  assert.ok(a.reasons[0].text.length < 100)
  assert.ok(a.reasons[0].text.includes('…'))
})

test('ties are broken the same way every time', () => {
  const a = buildAlerts([c({ id: 'b', reference: 'NM-2', urgent: true }), c({ id: 'a', reference: 'NM-1', urgent: true })], [], TODAY)
  assert.deepEqual(a.map((x) => x.reference), ['NM-1', 'NM-2'])
})

test('nextDeadline is the nearest one today or later; passed ones are not "next"', () => {
  const cases = [
    c({ id: 'passed', deadlineDate: '2026-12-01' }),
    c({ id: 'far', deadlineDate: '2027-02-01' }),
    c({ id: 'near', deadlineDate: '2026-12-20' }),
    c({ id: 'none' }),
  ]
  const next = nextDeadline(cases, TODAY)
  assert.equal(next?.id, 'near')
  assert.equal(next?.days, 3)
  assert.equal(nextDeadline([c({ id: 'p', deadlineDate: '2026-12-01' }), c({ id: 'n' })], TODAY), null)
  assert.equal(nextDeadline([], TODAY), null)
})

test('closedPercent is a whole number between 0 and 100, and 0 with no cases', () => {
  assert.equal(closedPercent(12, 40), 30)
  assert.equal(closedPercent(1, 3), 33)
  assert.equal(closedPercent(0, 0), 0)
  assert.equal(closedPercent(5, 0), 0)
  assert.equal(closedPercent(50, 40), 100)
  assert.equal(closedPercent(Number.NaN, 40), 0)
})

test('taskWindows: overdue ends yesterday, this week is today through today + 6', () => {
  assert.deepEqual(taskWindows('2026-12-17'), { overdueTo: '2026-12-16', soonFrom: '2026-12-17', soonTo: '2026-12-23' })
  assert.deepEqual(taskWindows('2026-12-28'), { overdueTo: '2026-12-27', soonFrom: '2026-12-28', soonTo: '2027-01-03' })
})
