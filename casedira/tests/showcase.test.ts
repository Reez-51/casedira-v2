import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { SOON_DAYS } from '../src/caseSignals.ts'
import { buildShowcase } from '../src/site/showcase.ts'

const TODAY = '2026-12-18'

describe('buildShowcase (the sample caseload behind the landing page)', () => {
  const s = buildShowcase(TODAY)

  it('counts the sample list instead of stating numbers: the parts add up to the whole', () => {
    assert.equal(s.counts.open + s.counts.onHold + s.counts.closed, s.counts.all)
    assert.equal(s.counts.all, 12)
    assert.ok(s.counts.urgent >= 1 && s.counts.urgent <= s.counts.open)
  })

  it('flags cases with the dashboard rules and says why, most pressing first', () => {
    assert.ok(s.alerts.length >= 3)
    for (const a of s.alerts) {
      assert.ok(a.reasons.length > 0)
      assert.ok(a.reasons.every((r) => r.text.length > 0))
    }
    const scores = s.alerts.map((a) => a.score)
    assert.deepEqual(scores, [...scores].sort((a, b) => b - a))
    // Urgent plus an overdue task outranks urgent plus a deadline in two days: the rules decide, not the sample.
    assert.deepEqual(s.alerts.map((a) => a.title).slice(0, 2), ['Unpaid wages claim', 'Eviction without notice'])
    assert.ok(s.alerts[0].reasons.some((r) => r.text === 'Marked urgent'))
    assert.ok(s.alerts[0].reasons.some((r) => /^Overdue task: .* 3 days late$/.test(r.text)))
    assert.ok(s.alerts[1].reasons.some((r) => r.text === 'Deadline is in 2 days'))
  })

  it('never flags a case that is not open', () => {
    const closedOrHeld = ['Inheritance of a family home', 'Disputed utility bill', 'Small claim for unpaid rent']
    for (const a of s.alerts) assert.ok(!closedOrHeld.includes(a.title))
  })

  it('reports the tasks, the closed share and the next deadline', () => {
    assert.equal(s.overdueTasks, 1)
    assert.equal(s.dueSoonTasks, 3)
    assert.equal(s.closedPercent, 25)
    assert.equal(s.next?.days, 2)
    assert.equal(s.nextText, 'in 2 days')
    assert.ok(s.dueSoonTasks <= s.alerts.length + SOON_DAYS)
  })

  it('keeps the same distances whatever "today" is, so the sentences never go stale', () => {
    const later = buildShowcase('2027-03-02')
    assert.deepEqual(
      later.alerts.map((a) => a.reasons.map((r) => r.text)),
      s.alerts.map((a) => a.reasons.map((r) => r.text)),
    )
    assert.equal(later.nextText, s.nextText)
    assert.deepEqual(later.counts, s.counts)
  })

  it('lists a few open cases for the caseload cards', () => {
    assert.equal(s.caseload.length, 3)
    assert.ok(s.caseload.every((c) => c.reference.startsWith('CS-2026-')))
  })
})
