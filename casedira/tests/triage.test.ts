// Run with: npm test
// The rules the submissions and applications desks share (src/forms/triage.ts): reasons and notes.
import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { FORM_ERROR, TRIAGE_LIMITS, buildNotesPatch, normalizeText, reasonProblem } from '../src/forms/triage.ts'

describe('reasonProblem  (decline_reason / status_reason: 2 to 2000 characters, and new)', () => {
  it('accepts a reason of 2 to 2000 characters', () => {
    assert.equal(reasonProblem('ab', null), null)
    assert.equal(reasonProblem('x'.repeat(2000), null), null)
  })

  it('counts the text without the blanks around it', () => {
    assert.match(reasonProblem('   a   ', null) ?? '', /at least 2/)
    assert.match(reasonProblem('', null) ?? '', /at least 2/)
    assert.match(reasonProblem('x'.repeat(2001), null) ?? '', /at most 2000/)
  })

  it('refuses the same text as the previous reason (it must be new), ignoring surrounding blanks', () => {
    assert.match(reasonProblem('Out of scope', 'Out of scope') ?? '', /new reason/)
    assert.match(reasonProblem('  Out of scope ', 'Out of scope') ?? '', /new reason/)
    assert.equal(reasonProblem('Out of scope for us', 'Out of scope'), null)
    assert.equal(reasonProblem('Out of scope', null), null)
    assert.equal(reasonProblem('Out of scope', ''), null)
  })
})

describe('buildNotesPatch  (review_notes, public_message: send only what changed)', () => {
  const current = { review_notes: 'Old note', public_message: 'We will call.' }

  it('sends only the text that changed', () => {
    const a = buildNotesPatch(current, { reviewNotes: 'New note', publicMessage: 'We will call.' })
    assert.deepEqual(a, { body: { review_notes: 'New note' }, errors: {} })
    const b = buildNotesPatch(current, { reviewNotes: 'Old note', publicMessage: 'Call on Monday.' })
    assert.deepEqual(b, { body: { public_message: 'Call on Monday.' }, errors: {} })
    const both = buildNotesPatch(current, { reviewNotes: 'x', publicMessage: 'y' })
    assert.deepEqual(both.body, { review_notes: 'x', public_message: 'y' })
  })

  it('emptying a box clears the text: it is sent as null', () => {
    const r = buildNotesPatch(current, { reviewNotes: '', publicMessage: '   ' })
    assert.deepEqual(r.body, { review_notes: null, public_message: null })
  })

  it('nothing typed over nothing is no change', () => {
    const r = buildNotesPatch({ review_notes: null, public_message: null }, { reviewNotes: '  ', publicMessage: '' })
    assert.equal(r.body, null)
    assert.match(r.errors[FORM_ERROR], /Nothing to save/)
  })

  it('the same text with different blanks around it is no change', () => {
    const r = buildNotesPatch(current, { reviewNotes: ' Old note ', publicMessage: 'We will call.\n' })
    assert.equal(r.body, null)
    assert.match(r.errors[FORM_ERROR], /Nothing to save/)
  })

  it('stored text with blanks around it is compared without them', () => {
    const r = buildNotesPatch({ review_notes: '  Old note ', public_message: null }, { reviewNotes: 'Old note', publicMessage: '' })
    assert.equal(r.body, null)
  })

  it('refuses text over the documented limits (5000 for notes, 1000 for the message) and sends nothing', () => {
    const long = buildNotesPatch(current, { reviewNotes: 'x'.repeat(TRIAGE_LIMITS.reviewNotesMax + 1), publicMessage: 'y'.repeat(TRIAGE_LIMITS.publicMessageMax + 1) })
    assert.equal(long.body, null)
    assert.match(long.errors.review_notes, /5000/)
    assert.match(long.errors.public_message, /1000/)
    const exact = buildNotesPatch({ review_notes: null, public_message: null }, { reviewNotes: 'x'.repeat(5000), publicMessage: 'y'.repeat(1000) })
    assert.ok(exact.body)
  })
})

describe('normalizeText', () => {
  it('treats nothing and blanks as the same', () => {
    assert.equal(normalizeText(null), '')
    assert.equal(normalizeText(undefined), '')
    assert.equal(normalizeText('  a b  '), 'a b')
  })
})
