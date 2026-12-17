// Run with: npm test
import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { addDaysIso, firstName, formatDate, formatDateTime, formatTime, isoDate, personName, titleCase, todayIso } from '../src/format.ts'

describe('formatDate', () => {
  it('shows a calendar date as that same day, whatever the timezone (no UTC shift)', () => {
    assert.match(formatDate('2026-12-01', 'en-GB'), /^1 Dec 2026$/)
    assert.match(formatDate('2026-01-31', 'en-GB'), /^31 Jan 2026$/)
  })
  it('reads a timestamp', () => {
    assert.match(formatDate('2026-12-16T10:00:00Z', 'en-GB'), /^1[56] Dec 2026$/)
  })
  it('shows a dash for nothing or for rubbish', () => {
    for (const bad of [null, undefined, '', 'not a date', '2026-13-45x']) assert.equal(formatDate(bad), '—')
  })
})

describe('formatDateTime and formatTime', () => {
  it('shows a dash for nothing or rubbish', () => {
    assert.equal(formatDateTime(null), '—')
    assert.equal(formatDateTime('nope'), '—')
    assert.match(formatDateTime('2026-12-16T10:05:00Z', 'en-GB'), /Dec 2026/)
  })
  it('keeps HH:MM of a due time', () => {
    assert.equal(formatTime('14:30:00'), '14:30')
    assert.equal(formatTime('09:05'), '09:05')
    assert.equal(formatTime(null), '')
    assert.equal(formatTime('soon'), '')
  })
})

describe('titleCase', () => {
  it('turns an enum into words', () => {
    assert.equal(titleCase('filing_deadline'), 'Filing deadline')
    assert.equal(titleCase('open'), 'Open')
    assert.equal(titleCase(null), '—')
  })
})

describe('calendar helpers', () => {
  it('writes local dates as YYYY-MM-DD', () => {
    assert.equal(isoDate(new Date(2026, 0, 5)), '2026-01-05')
    assert.equal(todayIso(new Date(2026, 11, 17)), '2026-12-17')
  })
  it('counts days across month and year ends', () => {
    const from = new Date(2026, 0, 1)
    assert.equal(addDaysIso(-1, from), '2025-12-31')
    assert.equal(addDaysIso(30, new Date(2026, 1, 1)), '2026-03-03')
    assert.equal(addDaysIso(0, from), '2026-01-01')
  })
})

describe('personName', () => {
  it('uses the name, then the id, then a stand-in', () => {
    assert.equal(personName({ full_name: 'Amina Yusuf' }), 'Amina Yusuf')
    assert.equal(personName({ full_name: null, id: 'abc' }), 'abc')
    assert.equal(personName({ full_name: '' }), 'A colleague')
    assert.equal(personName(null), 'Not assigned')
    assert.equal(personName(undefined, 'Nobody'), 'Nobody')
  })
})

describe('firstName', () => {
  it('is the first word of the full name', () => {
    assert.equal(firstName('ThankGod Sunday'), 'ThankGod')
    assert.equal(firstName('Ada Obi Okafor'), 'Ada')
    assert.equal(firstName('Amina'), 'Amina')
  })

  it('ignores extra spaces and line breaks', () => {
    assert.equal(firstName('  Ada   Obi '), 'Ada')
    assert.equal(firstName('\nAda\tObi'), 'Ada')
  })

  it('skips a leading title when a name follows it', () => {
    assert.equal(firstName('Dr. Ada Obi'), 'Ada')
    assert.equal(firstName('Barr Chinedu Eze'), 'Chinedu')
    assert.equal(firstName('PROF Ada Obi'), 'Ada')
    // a title alone is all there is: keep it rather than say nothing
    assert.equal(firstName('Dr'), 'Dr')
    // not a title: a real name that happens to start the same way
    assert.equal(firstName('Drew Obi'), 'Drew')
  })

  it('uses the fallback when there is no name', () => {
    assert.equal(firstName(null), '')
    assert.equal(firstName(undefined, 'there'), 'there')
    assert.equal(firstName('   ', 'there'), 'there')
    assert.equal(firstName('', 'there'), 'there')
  })
})
