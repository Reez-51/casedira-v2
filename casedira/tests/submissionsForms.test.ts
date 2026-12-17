// Run with: npm test
// The rules of the submissions inbox (src/forms/submissions.ts), from PATCH /submissions/{id},
// POST /submissions/{id}/convert and GET /submissions in the OpenAPI document.
import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  AREA_NONE,
  acceptBlocker,
  allowedConflictChecks,
  allowedSubmissionMoves,
  checkConflictChange,
  checkConvert,
  checkSubmissionStage,
  hasSubmissionFilters,
  looksLikeId,
  toSubmissionQuery,
  type SubmissionFilters,
} from '../src/forms/submissions.ts'

const AREA = '3f2b8c1e-9d4a-4f6b-8a2e-1c5d7e9f0a3b'

describe('allowedSubmissionMoves  (the documented stage moves)', () => {
  it('new -> in_review or declined; in_review -> accepted or declined; accepted/declined -> in_review', () => {
    assert.deepEqual(allowedSubmissionMoves('new'), ['in_review', 'declined'])
    assert.deepEqual(allowedSubmissionMoves('in_review'), ['accepted', 'declined'])
    assert.deepEqual(allowedSubmissionMoves('accepted'), ['in_review'])
    assert.deepEqual(allowedSubmissionMoves('declined'), ['in_review'])
  })

  it('converted is never set by hand and has no moves; a stage we do not know has none either', () => {
    assert.deepEqual(allowedSubmissionMoves('converted'), [])
    assert.deepEqual(allowedSubmissionMoves('archived'), [])
    assert.deepEqual(allowedSubmissionMoves('constructor'), [])
  })

  it('no move ever offers `new` or `converted` (PATCH accepts only in_review, accepted, declined)', () => {
    for (const from of ['new', 'in_review', 'accepted', 'declined', 'converted']) {
      for (const to of allowedSubmissionMoves(from)) assert.ok(['in_review', 'accepted', 'declined'].includes(to))
    }
  })
})

describe('checkSubmissionStage', () => {
  const current = { status: 'new', conflict_check: 'pending', decline_reason: null }

  it('a plain move sends only the status', () => {
    assert.deepEqual(checkSubmissionStage(current, { status: 'in_review', declineReason: 'ignored' }), { body: { status: 'in_review' }, errors: {} })
  })

  it('declining needs a reason of 2 to 2000 characters, sent in the same request, trimmed', () => {
    assert.deepEqual(checkSubmissionStage(current, { status: 'declined', declineReason: '  Out of scope  ' }), {
      body: { status: 'declined', decline_reason: 'Out of scope' },
      errors: {},
    })
    const none = checkSubmissionStage(current, { status: 'declined', declineReason: '' })
    assert.equal(none.body, null)
    assert.match(none.errors.decline_reason, /at least 2/)
    assert.equal(checkSubmissionStage(current, { status: 'declined', declineReason: 'x' }).body, null)
  })

  it('the decline reason must be new, not the previous one', () => {
    const again = checkSubmissionStage({ ...current, status: 'in_review', decline_reason: 'Out of scope' }, { status: 'declined', declineReason: 'Out of scope' })
    assert.equal(again.body, null)
    assert.match(again.errors.decline_reason, /new reason/)
  })

  it('accepting needs the conflict check to be clear: pending and conflict_found are refused with the reason', () => {
    for (const check of ['pending', 'conflict_found']) {
      const r = checkSubmissionStage({ status: 'in_review', conflict_check: check, decline_reason: null }, { status: 'accepted', declineReason: '' })
      assert.equal(r.body, null)
      assert.match(r.errors.status, /Clear/)
    }
    assert.deepEqual(checkSubmissionStage({ status: 'in_review', conflict_check: 'clear', decline_reason: null }, { status: 'accepted', declineReason: '' }).body, { status: 'accepted' })
  })

  it('a submission with a conflict can still be declined', () => {
    const r = checkSubmissionStage({ status: 'in_review', conflict_check: 'conflict_found', decline_reason: null }, { status: 'declined', declineReason: 'Conflict of interest' })
    assert.deepEqual(r.body, { status: 'declined', decline_reason: 'Conflict of interest' })
  })

  it('a move the database refuses is refused here, in words', () => {
    const skip = checkSubmissionStage(current, { status: 'accepted', declineReason: '' }) // new -> accepted skips a stage
    assert.equal(skip.body, null)
    assert.match(skip.errors.status, /new cannot move to accepted/)
    assert.match(checkSubmissionStage(current, { status: 'converted', declineReason: '' }).errors.status, /cannot move to converted/)
    assert.match(checkSubmissionStage(current, { status: '', declineReason: '' }).errors.status, /Choose the stage/)
  })
})

describe('conflict check', () => {
  it('acceptBlocker is null only for clear', () => {
    assert.equal(acceptBlocker('clear'), null)
    assert.match(acceptBlocker('pending') ?? '', /Clear/)
    assert.match(acceptBlocker('conflict_found') ?? '', /Clear/)
  })

  it('while accepted, the check can only stay clear', () => {
    assert.deepEqual(allowedConflictChecks('accepted'), ['clear'])
    assert.deepEqual(allowedConflictChecks('in_review'), ['pending', 'clear', 'conflict_found'])
  })

  it('sends only the conflict_check', () => {
    assert.deepEqual(checkConflictChange({ status: 'in_review', conflict_check: 'pending' }, 'clear'), { body: { conflict_check: 'clear' }, errors: {} })
    assert.deepEqual(checkConflictChange({ status: 'new', conflict_check: 'pending' }, 'conflict_found').body, { conflict_check: 'conflict_found' })
  })

  it('refuses a change to nothing new, an unknown value, and a change away from clear while accepted', () => {
    assert.match(checkConflictChange({ status: 'new', conflict_check: 'clear' }, 'clear').errors.conflict_check, /already clear/)
    assert.match(checkConflictChange({ status: 'new', conflict_check: 'clear' }, 'maybe').errors.conflict_check, /Choose/)
    const accepted = checkConflictChange({ status: 'accepted', conflict_check: 'clear' }, 'conflict_found')
    assert.equal(accepted.body, null)
    assert.match(accepted.errors.conflict_check, /stay Clear/)
  })
})

describe('checkConvert  (POST /submissions/{id}/convert)', () => {
  it('with a focus area the case takes it: the body is empty', () => {
    assert.deepEqual(checkConvert({ hasFocusArea: true, focusAreaId: '' }), { body: {}, errors: {} })
    assert.deepEqual(checkConvert({ hasFocusArea: true, focusAreaId: AREA }).body, {})
  })

  it('without one ("not sure") a focus area id is required (400 otherwise)', () => {
    assert.deepEqual(checkConvert({ hasFocusArea: false, focusAreaId: AREA }), { body: { focus_area_id: AREA }, errors: {} })
    const none = checkConvert({ hasFocusArea: false, focusAreaId: '' })
    assert.equal(none.body, null)
    assert.match(none.errors.focus_area_id, /Choose the focus area/)
    assert.equal(checkConvert({ hasFocusArea: false, focusAreaId: 'not-an-id' }).body, null)
  })

  it('looksLikeId accepts a UUID and nothing else', () => {
    assert.ok(looksLikeId(AREA))
    assert.ok(!looksLikeId(''))
    assert.ok(!looksLikeId(`${AREA}x`))
    assert.ok(!looksLikeId('../etc'))
  })
})

describe('the list filters', () => {
  const none: SubmissionFilters = { page: 1, status: null, check: null, urgent: null, safety: null, area: null, q: '', sort: 'priority' }

  it('no filters: just the page, the limit and the sort', () => {
    assert.deepEqual(toSubmissionQuery(none), {
      page: 1,
      limit: 20,
      status: undefined,
      conflict_check: undefined,
      urgent: undefined,
      safety: undefined,
      focus_area_id: undefined,
      unassigned: undefined,
      q: undefined,
      sort: 'priority',
    })
  })

  it('maps every filter to its documented query parameter', () => {
    const q = toSubmissionQuery({ ...none, page: 3, status: 'new', check: 'clear', urgent: 'yes', safety: 'no', area: AREA, q: ' land ', sort: 'oldest' })
    assert.deepEqual(q, {
      page: 3,
      limit: 20,
      status: 'new',
      conflict_check: 'clear',
      urgent: true,
      safety: false, // "no" means `false` (only the others), which is different from not set
      focus_area_id: AREA,
      unassigned: undefined,
      q: 'land',
      sort: 'oldest',
    })
  })

  it('the "not sure" choice is unassigned=true, with no focus_area_id', () => {
    const q = toSubmissionQuery({ ...none, area: AREA_NONE })
    assert.equal(q.unassigned, true)
    assert.equal(q.focus_area_id, undefined)
  })

  it('a 1-character search is not sent, and is not a filter', () => {
    assert.equal(toSubmissionQuery({ ...none, q: 'a' }).q, undefined)
    assert.equal(hasSubmissionFilters({ ...none, q: 'a' }), false)
    assert.equal(hasSubmissionFilters({ ...none, q: 'ab' }), true)
  })

  it('hasSubmissionFilters: any narrowing filter counts, the sort order does not', () => {
    assert.equal(hasSubmissionFilters(none), false)
    assert.equal(hasSubmissionFilters({ ...none, sort: 'oldest', page: 4 }), false)
    for (const patch of [{ status: 'new' }, { check: 'pending' }, { urgent: 'no' }, { safety: 'yes' }, { area: AREA_NONE }]) {
      assert.equal(hasSubmissionFilters({ ...none, ...patch }), true)
    }
  })
})
