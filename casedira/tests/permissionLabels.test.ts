// Run with: npm test
import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { PERMISSIONS } from '../src/permissions.ts'
import { PERMISSION_LABELS, permissionLabel } from '../src/permissionLabels.ts'

describe('permission labels', () => {
  it('words every one of the backend permission keys, and nothing else', () => {
    assert.deepEqual(Object.keys(PERMISSION_LABELS).sort(), [...PERMISSIONS].sort())
    for (const key of PERMISSIONS) assert.ok(PERMISSION_LABELS[key].length > 3, key)
  })

  it('shows an unknown key as readable words instead of dropping it', () => {
    assert.equal(permissionLabel('do_something_new'), 'do something new')
    assert.equal(permissionLabel('create_cases'), 'Open new cases')
  })
})
