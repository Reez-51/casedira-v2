// Run with: npm test
// Showing the server's field errors on the case forms (parties, documents, tasks).
import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { errorFor, leftoverErrors } from '../src/forms/caseFormErrors.ts'

describe('errorFor', () => {
  it('finds the message for a field, also when the server names it with a path in front', () => {
    assert.equal(errorFor({ email: 'Invalid email' }, 'email'), 'Invalid email')
    assert.equal(errorFor({ 'body.email': 'Invalid email' }, 'email'), 'Invalid email')
    assert.equal(errorFor({ phone: 'x' }, 'email'), undefined)
    assert.equal(errorFor({}, 'email'), undefined)
  })

  it('does not mistake a field whose name merely ends the same way', () => {
    assert.equal(errorFor({ secondary_email: 'x' }, 'email'), undefined)
  })
})

describe('leftoverErrors', () => {
  it('returns the messages for fields the form has no input for, so they are not invisible', () => {
    assert.deepEqual(leftoverErrors({ title: 'Too short', 'files.0.mime_type': 'Not accepted' }, ['title']), ['Not accepted'])
  })

  it('returns nothing when every message belongs to a shown field', () => {
    assert.deepEqual(leftoverErrors({ title: 'Too short', 'body.due_date': 'Bad date' }, ['title', 'due_date']), [])
    assert.deepEqual(leftoverErrors({}, ['title']), [])
  })
})
