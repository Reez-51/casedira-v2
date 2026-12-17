// Run with: npm test
// How the review desks word API values (src/pages/staff/inbox/display.ts): pure helpers, no browser.
import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  APPLICATION_STATUS_LABELS,
  SUBMISSION_STATUS_LABELS,
  applicationHistory,
  applicationStatusTone,
  backToList,
  conflictTone,
  countryName,
  formatDuration,
  labelOf,
  languageName,
  placeText,
  submissionHistory,
  submissionStatusTone,
  whoText,
} from '../src/pages/staff/inbox/display.ts'

describe('labelOf', () => {
  it('uses the label of a documented value and a readable version of an unknown one', () => {
    assert.equal(labelOf(SUBMISSION_STATUS_LABELS, 'in_review'), 'In review')
    assert.equal(labelOf(APPLICATION_STATUS_LABELS, 'pending'), 'Received')
    assert.equal(labelOf(SUBMISSION_STATUS_LABELS, 'on_hold'), 'On hold')
    assert.equal(labelOf(SUBMISSION_STATUS_LABELS, ''), '—')
    assert.equal(labelOf(SUBMISSION_STATUS_LABELS, null), '—')
  })

  it('a value named like an object property is not mistaken for a label', () => {
    assert.equal(labelOf(SUBMISSION_STATUS_LABELS, 'constructor'), 'Constructor')
    assert.equal(labelOf(SUBMISSION_STATUS_LABELS, 'toString'), 'ToString')
  })
})

describe('tones', () => {
  it('a new submission and a pending check need attention; accepted and clear are fine; a conflict is flagged', () => {
    assert.equal(submissionStatusTone('new'), 'w')
    assert.equal(submissionStatusTone('accepted'), 'ok')
    assert.equal(submissionStatusTone('converted'), 'ok')
    assert.equal(submissionStatusTone('declined'), '')
    assert.equal(conflictTone('pending'), 'w')
    assert.equal(conflictTone('clear'), 'ok')
    assert.equal(conflictTone('conflict_found'), 'b')
    assert.equal(conflictTone('something else'), 'w')
    assert.equal(applicationStatusTone('pending'), 'w')
    assert.equal(applicationStatusTone('accepted'), 'ok')
    assert.equal(applicationStatusTone('rejected'), '')
  })
})

describe('backToList  (the way back keeps the list\'s page and filters, and only that)', () => {
  const LIST = '/submissions'

  it('returns the list address the list itself passed', () => {
    assert.equal(backToList({ from: '/submissions?sub_status=new&sub_page=2' }, LIST), '/submissions?sub_status=new&sub_page=2')
    assert.equal(backToList({ from: '/submissions' }, LIST), '/submissions')
  })

  it('opened from a link or a bookmark (no state) goes to the plain list', () => {
    assert.equal(backToList(undefined, LIST), LIST)
    assert.equal(backToList(null, LIST), LIST)
    assert.equal(backToList({}, LIST), LIST)
    assert.equal(backToList('x', LIST), LIST)
    assert.equal(backToList({ from: 42 }, LIST), LIST)
  })

  it('never sends the person anywhere else, whatever the state says', () => {
    for (const from of [
      '/cases',
      '/submissionsX',
      '/submissions/other',
      '//evil.example/submissions',
      'https://evil.example/submissions?x=1',
      'javascript:alert(1)',
      '/submissions?x=1#frag',
      '/submissions?x=1 y',
      '/submissions?\\evil',
    ]) {
      assert.equal(backToList({ from }, LIST), LIST, from)
    }
  })

  it('works for the applications list too', () => {
    assert.equal(backToList({ from: '/applications?appl_status=pending' }, '/applications'), '/applications?appl_status=pending')
    assert.equal(backToList({ from: '/submissions?sub_page=2' }, '/applications'), '/applications')
  })
})

describe('whoText', () => {
  it('names the person, or says a staff member when the name is hidden (needs view_staff), or the fallback for nobody', () => {
    assert.equal(whoText({ id: 'u1', full_name: 'Sam Supervisor' }, 'the system'), 'Sam Supervisor')
    assert.equal(whoText({ id: 'u1', full_name: null }, 'the system'), 'A staff member')
    assert.equal(whoText(null, 'the system'), 'the system')
  })
})

describe('submissionHistory', () => {
  it('words each documented event, oldest first as the server sent them', () => {
    const entries = submissionHistory([
      { id: 1, created_at: '2026-12-12T10:15:30.000Z', event: 'submitted', from_value: null, to_value: 'new', reason: null, actor: null },
      { id: 2, created_at: '2026-12-13T08:00:00.000Z', event: 'conflict_check_changed', from_value: 'pending', to_value: 'clear', reason: null, actor: { id: 'u1', full_name: 'Sam' } },
      { id: 3, created_at: '2026-12-13T09:00:00.000Z', event: 'status_changed', from_value: 'in_review', to_value: 'declined', reason: 'Out of scope', actor: { id: 'u1', full_name: null } },
    ])
    assert.deepEqual(
      entries.map((e) => [e.id, e.title, e.by, e.reason]),
      [
        [1, 'Submitted through the public form', 'the person who submitted it', null],
        [2, 'Conflict check changed from pending to clear', 'Sam', null],
        [3, 'Stage changed from in review to declined', 'A staff member', 'Out of scope'],
      ],
    )
  })

  it('an event we do not know is still shown', () => {
    const [entry] = submissionHistory([{ id: 9, created_at: '', event: 'note_added', from_value: null, to_value: 'ok', reason: null, actor: null }])
    assert.equal(entry.title, 'Note added: Ok')
  })
})

describe('applicationHistory', () => {
  it('words each documented event; a null actor is the applicant or the system', () => {
    const entries = applicationHistory([
      { id: 1, created_at: '', event: 'submitted', from_status: null, to_status: 'pending', reason: null, actor: null, profile_id: null },
      { id: 2, created_at: '', event: 'status_changed', from_status: 'pending', to_status: 'rejected', reason: 'Not enough experience', actor: { id: 'u1', full_name: 'Sam' }, profile_id: null },
      { id: 3, created_at: '', event: 'invited', from_status: null, to_status: null, reason: null, actor: { id: 'u1', full_name: 'Sam' }, profile_id: 'p1' },
      { id: 4, created_at: '', event: 'status_changed', from_status: 'pending', to_status: 'withdrawn', reason: null, actor: null, profile_id: null },
    ])
    assert.deepEqual(
      entries.map((e) => [e.title, e.by]),
      [
        ['Application received', 'the applicant'],
        ['Stage changed from received to rejected', 'Sam'],
        ['Invited to become a paralegal', 'Sam'],
        ['Stage changed from received to withdrawn', 'the applicant or the system'],
      ],
    )
    assert.equal(entries[1].reason, 'Not enough experience')
  })
})

describe('places, languages and lengths', () => {
  it('placeText keeps the parts that are filled in', () => {
    assert.equal(placeText('Ikeja', 'Lagos', 'Nigeria (NG)'), 'Ikeja, Lagos, Nigeria (NG)')
    assert.equal(placeText(null, 'Lagos', ''), 'Lagos')
    assert.equal(placeText(null, undefined, '  '), '')
  })

  it('countryName and languageName name a code and fall back to the code itself', () => {
    assert.equal(countryName(''), '')
    assert.equal(countryName(null), '')
    assert.match(countryName('ng'), /NG\)$/)
    assert.equal(countryName('not a code!'), 'not a code!')
    assert.equal(languageName(undefined), '')
    assert.equal(languageName('not a language!'), 'not a language!')
  })

  it('formatDuration: m:ss for a voice note, h:mm:ss over an hour, nothing when it is not a voice note', () => {
    assert.equal(formatDuration(75), '1:15')
    assert.equal(formatDuration(5), '0:05')
    assert.equal(formatDuration(3725), '1:02:05')
    assert.equal(formatDuration(null), '')
    assert.equal(formatDuration(undefined), '')
    assert.equal(formatDuration(-3), '')
  })
})
