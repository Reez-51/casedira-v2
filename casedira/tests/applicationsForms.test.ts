// Run with: npm test
// The rules of the applications desk (src/forms/applications.ts), from PATCH /applications/{id},
// POST /applications/{id}/invite and GET /applications in the OpenAPI document.
import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  REASON_STATUSES,
  allowedApplicationMoves,
  buildInviteBody,
  canInviteApplicant,
  checkApplicationStage,
  hasApplicationFilters,
  toApplicationQuery,
} from '../src/forms/applications.ts'

describe('allowedApplicationMoves  (the documented stage moves)', () => {
  it('pending -> processing, rejected, withdrawn', () => {
    assert.deepEqual(allowedApplicationMoves('pending', false), ['processing', 'rejected', 'withdrawn'])
  })

  it('processing -> accepted, rejected, withdrawn, or back to pending', () => {
    assert.deepEqual([...allowedApplicationMoves('processing', false)].sort(), ['accepted', 'pending', 'rejected', 'withdrawn'])
  })

  it('accepted goes back to processing only until the person has been invited', () => {
    assert.deepEqual(allowedApplicationMoves('accepted', false), ['processing'])
    assert.deepEqual(allowedApplicationMoves('accepted', true), [])
  })

  it('rejected goes back to processing; withdrawn is final; a stage we do not know has no moves', () => {
    assert.deepEqual(allowedApplicationMoves('rejected', false), ['processing'])
    assert.deepEqual(allowedApplicationMoves('withdrawn', false), [])
    assert.deepEqual(allowedApplicationMoves('on_hold', false), [])
    assert.deepEqual(allowedApplicationMoves('toString', false), [])
  })

  it('rejected and withdrawn are the stages that need a reason', () => {
    assert.deepEqual([...REASON_STATUSES], ['rejected', 'withdrawn'])
  })
})

describe('checkApplicationStage', () => {
  const current = { status: 'pending', status_reason: null, invited: false }

  it('a plain move sends only the status', () => {
    assert.deepEqual(checkApplicationStage(current, { status: 'processing', reason: 'ignored' }), { body: { status: 'processing' }, errors: {} })
    assert.deepEqual(checkApplicationStage({ ...current, status: 'processing' }, { status: 'accepted', reason: '' }).body, { status: 'accepted' })
  })

  it('rejecting or withdrawing needs a reason of 2 to 2000 characters, sent in the same request, trimmed', () => {
    assert.deepEqual(checkApplicationStage(current, { status: 'rejected', reason: ' Not enough experience ' }), {
      body: { status: 'rejected', status_reason: 'Not enough experience' },
      errors: {},
    })
    assert.deepEqual(checkApplicationStage(current, { status: 'withdrawn', reason: 'Asked to withdraw' }).body, {
      status: 'withdrawn',
      status_reason: 'Asked to withdraw',
    })
    for (const status of ['rejected', 'withdrawn']) {
      const none = checkApplicationStage(current, { status, reason: ' ' })
      assert.equal(none.body, null)
      assert.match(none.errors.status_reason, /at least 2/)
    }
  })

  it('the reason must be new, not the previous one', () => {
    const r = checkApplicationStage({ status: 'rejected', status_reason: 'Not enough experience', invited: false }, { status: 'processing', reason: '' })
    assert.deepEqual(r.body, { status: 'processing' }) // going back needs no reason
    const again = checkApplicationStage({ status: 'processing', status_reason: 'Not enough experience', invited: false }, { status: 'rejected', reason: 'Not enough experience' })
    assert.equal(again.body, null)
    assert.match(again.errors.status_reason, /new reason/)
  })

  it('a move the database refuses is refused here, in words', () => {
    const skip = checkApplicationStage(current, { status: 'accepted', reason: '' }) // pending -> accepted is not allowed
    assert.equal(skip.body, null)
    assert.match(skip.errors.status, /pending cannot move to accepted/)
    assert.match(checkApplicationStage({ status: 'withdrawn', status_reason: 'x', invited: false }, { status: 'processing', reason: '' }).errors.status, /withdrawn cannot move/)
    assert.match(checkApplicationStage({ ...current, status: 'accepted', invited: true }, { status: 'processing', reason: '' }).errors.status, /accepted cannot move/)
    assert.match(checkApplicationStage(current, { status: '', reason: '' }).errors.status, /Choose the stage/)
  })
})

describe('invitations', () => {
  const base = { status: 'accepted', invited_profile_id: null, invited_at: null }

  it('only an accepted application that has not been invited can be invited', () => {
    assert.equal(canInviteApplicant(base), true)
    assert.equal(canInviteApplicant({ ...base, status: 'processing' }), false)
    assert.equal(canInviteApplicant({ ...base, status: 'pending' }), false)
    assert.equal(canInviteApplicant({ ...base, invited_profile_id: 'u1' }), false)
    assert.equal(canInviteApplicant({ ...base, invited_at: '2026-12-14T10:00:00.000Z' }), false)
  })

  it('assign_focus_areas is explicit, and false without manage_paralegal_focus', () => {
    assert.deepEqual(buildInviteBody({ mayAssignFocus: true, assignFocusAreas: true }), { assign_focus_areas: true })
    assert.deepEqual(buildInviteBody({ mayAssignFocus: true, assignFocusAreas: false }), { assign_focus_areas: false })
    assert.deepEqual(buildInviteBody({ mayAssignFocus: false, assignFocusAreas: true }), { assign_focus_areas: false })
  })
})

describe('the list filters', () => {
  it('maps the filters to the documented query parameters', () => {
    assert.deepEqual(toApplicationQuery({ page: 2, status: 'accepted', q: ' okafor ' }), { page: 2, limit: 20, status: 'accepted', q: 'okafor' })
    assert.deepEqual(toApplicationQuery({ page: 1, status: null, q: '' }), { page: 1, limit: 20, status: undefined, q: undefined })
  })

  it('a 1-character search is not sent, and is not a filter', () => {
    assert.equal(toApplicationQuery({ page: 1, status: null, q: 'o' }).q, undefined)
    assert.equal(hasApplicationFilters({ page: 1, status: null, q: 'o' }), false)
    assert.equal(hasApplicationFilters({ page: 1, status: null, q: 'ok' }), true)
    assert.equal(hasApplicationFilters({ page: 5, status: 'pending', q: '' }), true)
    assert.equal(hasApplicationFilters({ page: 5, status: null, q: '' }), false)
  })
})
