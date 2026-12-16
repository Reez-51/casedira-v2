// Run with: npm test   (Node's built-in test runner; no extra dependencies)
import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { PERMISSIONS, can, describeAccess, type Access, type Person } from '../src/permissions.ts'

const ME = '11111111-1111-4111-8111-111111111111'
const OTHER = '22222222-2222-4222-8222-222222222222'
const person = (permissions: Person['permissions']): Person => ({ id: ME, permissions })

describe('PERMISSIONS', () => {
  it('is the 16 keys of the backend PermissionSet, with no duplicates', () => {
    assert.equal(PERMISSIONS.length, 16)
    assert.equal(new Set(PERMISSIONS).size, 16)
  })
})

describe('can', () => {
  it('denies nobody-signed-in, whatever the screen needs', () => {
    assert.equal(can(null, undefined), false)
    assert.equal(can(undefined, { any: ['view_staff'] }), false)
  })

  it('lets any signed-in person open a screen that asks for nothing', () => {
    assert.equal(can(person({}), undefined), true)
    assert.equal(can(person(null), undefined), true)
    assert.equal(can(person(undefined), undefined), true)
  })

  it('`all` needs every key', () => {
    const access: Access = { all: ['create_cases', 'view_all_cases'] }
    assert.equal(can(person({ create_cases: true, view_all_cases: true }), access), true)
    assert.equal(can(person({ create_cases: true }), access), false)
    assert.equal(can(person({ view_all_cases: true }), access), false)
  })

  it('`any` needs one key', () => {
    const access: Access = { any: ['view_case_submissions', 'manage_case_submissions'] }
    assert.equal(can(person({ manage_case_submissions: true }), access), true)
    assert.equal(can(person({ view_case_submissions: true }), access), true)
    assert.equal(can(person({ view_staff: true }), access), false)
  })

  it('`all` and `any` together need both', () => {
    const access: Access = { all: ['view_staff'], any: ['edit_paralegals', 'manage_supervisors'] }
    assert.equal(can(person({ view_staff: true, edit_paralegals: true }), access), true)
    assert.equal(can(person({ view_staff: true }), access), false)
    assert.equal(can(person({ edit_paralegals: true }), access), false)
  })

  it('only `true` grants: false, missing, and non-boolean values do not', () => {
    const access: Access = { all: ['view_staff'] }
    assert.equal(can(person({ view_staff: false }), access), false)
    assert.equal(can(person({}), access), false)
    assert.equal(can(person(null), access), false)
    assert.equal(can(person({ view_staff: 'true' as unknown as boolean }), access), false)
    assert.equal(can(person({ view_staff: 1 as unknown as boolean }), access), false)
  })

  it('an empty list is a mistake and denies, instead of opening the screen to everyone', () => {
    assert.equal(can(person({ view_staff: true }), { all: [] }), false)
    assert.equal(can(person({ view_staff: true }), { any: [] }), false)
  })

  it('`orOwn`: your own id in the URL opens it without the permission; someone else does not', () => {
    const access: Access = { all: ['view_staff'], orOwn: 'staffId' }
    assert.equal(can(person({}), access, { staffId: ME }), true)
    assert.equal(can(person({}), access, { staffId: OTHER }), false)
    assert.equal(can(person({ view_staff: true }), access, { staffId: OTHER }), true)
    assert.equal(can(person({}), access, {}), false)
    assert.equal(can(person({}), access), false)
  })

  it('`orOwn` looks only at the param it names', () => {
    assert.equal(can(person({}), { all: ['view_staff'], orOwn: 'staffId' }, { caseId: ME }), false)
  })

  it('`orOwn` with no rule is open only to the owner', () => {
    assert.equal(can(person({}), { orOwn: 'staffId' }, { staffId: ME }), true)
    assert.equal(can(person({}), { orOwn: 'staffId' }, { staffId: OTHER }), false)
  })
})

describe('describeAccess', () => {
  it('says what a screen needs, for the "no access" page', () => {
    assert.equal(describeAccess(undefined), '')
    assert.equal(describeAccess({ all: ['create_cases', 'view_all_cases'] }), 'create_cases + view_all_cases')
    assert.equal(describeAccess({ any: ['onboard_paralegals', 'manage_supervisors'] }), 'onboard_paralegals or manage_supervisors')
    assert.equal(describeAccess({ all: ['view_staff'], any: ['edit_paralegals', 'manage_supervisors'] }), 'view_staff, and edit_paralegals or manage_supervisors')
  })
})
