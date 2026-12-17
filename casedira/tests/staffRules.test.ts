// Run with: npm test
// The pure rules of the team screens: who may do what, the forms' request bodies, the permission
// checklist and the wording of the audit trail. Each rule is something the OpenAPI document says.
import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  PERMISSION_GROUPS,
  STAFF_LIMITS,
  abilitiesOf,
  checkFocusSelection,
  describeHistory,
  diffIds,
  diffPermissions,
  focusAreasBody,
  historyActionTitle,
  mayGrant,
  permissionDraft,
  permissionName,
  permissionsBody,
  roleLabel,
  searchTerm,
  statusLabel,
  statusTone,
  validateProfile,
  validatePromotion,
  type Subject,
  type Viewer,
} from '../src/forms/staff.ts'
import { PERMISSIONS } from '../src/permissions.ts'

const all = (keys: readonly string[]) => Object.fromEntries(keys.map((k) => [k, true]))

const SUPERVISOR: Viewer = {
  id: 'sam',
  permissions: all(['view_staff', 'onboard_paralegals', 'edit_paralegals', 'manage_paralegal_status', 'manage_paralegal_focus', 'manage_supervisors']),
}
const PARALEGAL: Subject = { id: 'obi', role: 'paralegal', isDirector: false, status: 'active', activated: true }
const OTHER_SUPERVISOR: Subject = { id: 'tola', role: 'supervisor', isDirector: false, status: 'active', activated: true }
const DIRECTOR: Subject = { id: 'dir', role: 'supervisor', isDirector: true, status: 'active', activated: true }

describe('the permission checklist', () => {
  it('words every one of the 16 documented keys exactly once', () => {
    const keys = PERMISSION_GROUPS.flatMap((g) => g.items.map((i) => i.key))
    assert.deepEqual([...keys].sort(), [...PERMISSIONS].sort())
    for (const item of PERMISSION_GROUPS.flatMap((g) => g.items)) {
      assert.ok(item.label.length > 3, item.key)
      assert.ok(item.help.length > 10, item.key)
    }
  })

  it('shows a key it does not know as readable words', () => {
    assert.equal(permissionName('do_something_new'), 'do something new')
    assert.equal(permissionName('view_staff'), 'See the team')
  })

  it('a draft has all 16 keys: only a value that is exactly true is on', () => {
    const draft = permissionDraft({ view_staff: true, edit_cases: undefined, create_cases: false })
    assert.equal(Object.keys(draft).length, 16)
    assert.equal(draft.view_staff, true)
    assert.equal(draft.edit_cases, false)
    assert.equal(draft.assign_cases, false)
    assert.equal(permissionDraft(null).view_staff, false)
  })

  it('the request is the COMPLETE set, off keys included ("whatever is not true is off")', () => {
    const body = permissionsBody(permissionDraft({ view_focus_cases: true }))
    assert.equal(Object.keys(body.permissions).length, 16)
    assert.equal(body.permissions.view_focus_cases, true)
    assert.equal(body.permissions.view_staff, false)
  })

  it('names what saving would grant and revoke, in the documented order', () => {
    const before = permissionDraft({ view_focus_cases: true, edit_cases: true })
    const after = permissionDraft({ view_focus_cases: true, assign_cases: true, view_staff: true })
    assert.deepEqual(diffPermissions(before, after), { granted: ['view_staff', 'assign_cases'], revoked: ['edit_cases'] })
    assert.deepEqual(diffPermissions(before, before), { granted: [], revoked: [] })
  })

  it('"you cannot give a power you do not hold yourself": a lacked key is locked unless they already have it', () => {
    const mine = { view_staff: true, edit_cases: true }
    const before = permissionDraft({ assign_cases: true })
    assert.equal(mayGrant(mine, 'edit_cases', before), true)
    assert.equal(mayGrant(mine, 'create_cases', before), false)
    assert.equal(mayGrant(mine, 'assign_cases', before), true) // already theirs: leaving or restoring it gives nothing new
    assert.equal(mayGrant(null, 'edit_cases', before), false)
  })
})

describe('who may do what to a person', () => {
  it('a supervisor with the staff powers can do everything to a paralegal', () => {
    const a = abilitiesOf(SUPERVISOR, PARALEGAL)
    assert.deepEqual(
      { ...a },
      { isSelf: false, editProfile: true, changeStatus: true, changeRole: true, changePermissions: true, changeFocus: true, resendInvite: false, lock: null },
    )
  })

  it('every change needs view_staff as well ("the database function must be able to see the person")', () => {
    const noView: Viewer = { id: 'sam', permissions: { ...SUPERVISOR.permissions, view_staff: false } }
    const a = abilitiesOf(noView, PARALEGAL)
    assert.equal(a.editProfile || a.changeStatus || a.changeRole || a.changePermissions || a.changeFocus, false)
  })

  it('a paralegal is edited with edit_paralegals, a supervisor with manage_supervisors', () => {
    const editor: Viewer = { id: 'e', permissions: all(['view_staff', 'edit_paralegals']) }
    assert.equal(abilitiesOf(editor, PARALEGAL).editProfile, true)
    assert.equal(abilitiesOf(editor, OTHER_SUPERVISOR).editProfile, false)
    const boss: Viewer = { id: 'b', permissions: all(['view_staff', 'manage_supervisors']) }
    assert.equal(abilitiesOf(boss, OTHER_SUPERVISOR).editProfile, true)
    assert.equal(abilitiesOf(boss, PARALEGAL).editProfile, false)
  })

  it('status: manage_paralegal_status for a paralegal, manage_supervisors for a supervisor', () => {
    const mod: Viewer = { id: 'm', permissions: all(['view_staff', 'manage_paralegal_status']) }
    assert.equal(abilitiesOf(mod, PARALEGAL).changeStatus, true)
    assert.equal(abilitiesOf(mod, OTHER_SUPERVISOR).changeStatus, false)
    assert.equal(abilitiesOf(mod, PARALEGAL).changeRole, false) // role and permissions need manage_supervisors
    assert.equal(abilitiesOf(mod, PARALEGAL).changePermissions, false)
  })

  it('focus areas: manage_paralegal_focus, and only for a paralegal', () => {
    const focus: Viewer = { id: 'f', permissions: all(['view_staff', 'manage_paralegal_focus']) }
    assert.equal(abilitiesOf(focus, PARALEGAL).changeFocus, true)
    assert.equal(abilitiesOf(focus, OTHER_SUPERVISOR).changeFocus, false)
  })

  it('nobody changes their OWN status, role or permissions, but they may still edit their own name', () => {
    const self: Subject = { id: 'sam', role: 'supervisor', isDirector: false, status: 'active', activated: true }
    const a = abilitiesOf(SUPERVISOR, self)
    assert.equal(a.isSelf, true)
    assert.equal(a.lock, 'self')
    assert.equal(a.changeStatus || a.changeRole || a.changePermissions, false)
    assert.equal(a.editProfile, true)
  })

  it('the Director is protected: no status, role, permissions or rename by anyone else', () => {
    const a = abilitiesOf(SUPERVISOR, DIRECTOR)
    assert.equal(a.lock, 'director')
    assert.equal(a.editProfile || a.changeStatus || a.changeRole || a.changePermissions, false)
  })

  it('the Director may change their own name and title, and nothing else of theirs', () => {
    const director: Viewer = { id: 'dir', permissions: all(['view_staff', 'manage_supervisors', 'edit_paralegals', 'manage_paralegal_status']) }
    const a = abilitiesOf(director, DIRECTOR)
    assert.equal(a.editProfile, true)
    assert.equal(a.changeStatus || a.changeRole || a.changePermissions, false)
  })

  it('"Resend invitation" only while they have not activated and the account is not suspended', () => {
    const waiting: Subject = { ...PARALEGAL, activated: false }
    assert.equal(abilitiesOf(SUPERVISOR, waiting).resendInvite, true)
    assert.equal(abilitiesOf(SUPERVISOR, { ...waiting, status: 'suspended' }).resendInvite, false) // 409
    assert.equal(abilitiesOf(SUPERVISOR, { ...waiting, activated: true }).resendInvite, false)
    assert.equal(abilitiesOf(SUPERVISOR, { ...waiting, activated: null }).resendInvite, false)
  })

  it('resending needs onboard_paralegals for a paralegal and manage_supervisors for a supervisor', () => {
    const onboarder: Viewer = { id: 'o', permissions: all(['onboard_paralegals']) }
    assert.equal(abilitiesOf(onboarder, { ...PARALEGAL, activated: false }).resendInvite, true)
    assert.equal(abilitiesOf(onboarder, { ...OTHER_SUPERVISOR, activated: false }).resendInvite, false)
  })

  it('a person with no permissions can do nothing to anyone, and nobody can do anything when signed out', () => {
    const none = abilitiesOf({ id: 'x', permissions: {} }, PARALEGAL)
    assert.equal(none.editProfile || none.changeStatus || none.changeRole || none.changePermissions || none.changeFocus || none.resendInvite, false)
    assert.equal(abilitiesOf(null, PARALEGAL).editProfile, false)
  })

  it('a role this app does not know gets no role-based action', () => {
    const odd: Subject = { ...PARALEGAL, role: 'auditor' }
    const a = abilitiesOf(SUPERVISOR, odd)
    assert.equal(a.editProfile || a.changeStatus || a.changeRole || a.changeFocus, false)
  })
})

describe('editing a profile (PATCH /staff/{id})', () => {
  const current = { fullName: 'Obi Paralegal', title: null as string | null }

  it('sends only what changed', () => {
    assert.deepEqual(validateProfile(current, { fullName: 'Obinna Paralegal', title: '' }).body, { full_name: 'Obinna Paralegal' })
    assert.deepEqual(validateProfile(current, { fullName: 'Obi Paralegal', title: 'Senior Paralegal' }).body, { title: 'Senior Paralegal' })
  })

  it('an emptied title clears it with null; an already empty one is not a change', () => {
    assert.deepEqual(validateProfile({ fullName: 'Obi Paralegal', title: 'Senior' }, { fullName: 'Obi Paralegal', title: '  ' }).body, { title: null })
    const same = validateProfile(current, { fullName: 'Obi Paralegal', title: '' })
    assert.equal(same.unchanged, true)
    assert.equal(same.body, null)
  })

  it('trims, so a name that only differs by spaces is unchanged', () => {
    assert.equal(validateProfile(current, { fullName: '  Obi Paralegal ', title: '' }).unchanged, true)
  })

  it('name 2-255, title 2-100 (or empty)', () => {
    assert.ok(validateProfile(current, { fullName: 'O', title: '' }).errors.full_name)
    assert.ok(validateProfile(current, { fullName: 'x'.repeat(STAFF_LIMITS.nameMax + 1), title: '' }).errors.full_name)
    assert.equal(validateProfile(current, { fullName: 'x'.repeat(STAFF_LIMITS.nameMax), title: '' }).errors.full_name, undefined)
    assert.ok(validateProfile(current, { fullName: 'Obi Paralegal', title: 'L' }).errors.title)
    assert.ok(validateProfile(current, { fullName: 'Obi Paralegal', title: 'x'.repeat(STAFF_LIMITS.titleMax + 1) }).errors.title)
    assert.equal(validateProfile(current, { fullName: 'Obi Paralegal', title: 'Lead' }).errors.title, undefined)
  })

  it('never sends email, role, status or permissions (the API ignores them)', () => {
    const body = validateProfile(current, { fullName: 'New Name', title: 'Lead' }).body
    assert.deepEqual(Object.keys(body ?? {}).sort(), ['full_name', 'title'])
  })
})

describe('promoting (PATCH /staff/{id}/role)', () => {
  it('needs a title of 2-100 characters and a documented preset', () => {
    assert.deepEqual(validatePromotion({ title: ' Team Lead ', preset: 'supervisor_standard' }).body, { role: 'supervisor', title: 'Team Lead', preset: 'supervisor_standard' })
    assert.deepEqual(validatePromotion({ title: 'Lead', preset: 'supervisor_full' }).body?.preset, 'supervisor_full')
    assert.ok(validatePromotion({ title: '', preset: 'supervisor_standard' }).errors.title)
    assert.ok(validatePromotion({ title: 'x'.repeat(101), preset: 'supervisor_standard' }).errors.title)
    assert.ok(validatePromotion({ title: 'Lead', preset: 'god_mode' }).errors.preset)
    assert.equal(validatePromotion({ title: 'Lead', preset: 'god_mode' }).body, null)
  })
})

describe('focus areas (PUT /staff/{id}/focus-areas)', () => {
  it('sends the full list without duplicates; [] removes them all', () => {
    assert.deepEqual(focusAreasBody(['a', 'b', 'a']), { focus_area_ids: ['a', 'b'] })
    assert.deepEqual(focusAreasBody([]), { focus_area_ids: [] })
  })

  it('at most 20', () => {
    const ids = Array.from({ length: 21 }, (_, i) => `id-${i}`)
    assert.ok(checkFocusSelection(ids))
    assert.equal(checkFocusSelection(ids.slice(0, 20)), null)
  })

  it('says what is added and what is removed', () => {
    assert.deepEqual(diffIds(['a', 'b'], ['b', 'c']), { added: ['c'], removed: ['a'] })
  })
})

describe('search', () => {
  it('is sent only from 2 characters, trimmed, at most 100', () => {
    assert.equal(searchTerm('o'), undefined)
    assert.equal(searchTerm('  o  '), undefined)
    assert.equal(searchTerm(' ob '), 'ob')
    assert.equal(searchTerm('a'.repeat(300))?.length, 100)
  })
})

describe('words for the screen', () => {
  it('knows the two roles and two statuses, and shows others as readable words', () => {
    assert.equal(roleLabel('paralegal'), 'Paralegal')
    assert.equal(roleLabel('supervisor'), 'Supervisor')
    assert.equal(roleLabel('guest_lawyer'), 'Guest lawyer')
    assert.equal(statusLabel('suspended'), 'Suspended')
    assert.equal(statusTone('active'), 'ok')
    assert.equal(statusTone('suspended'), 'b')
    assert.equal(statusTone('archived'), '')
  })
})

describe('the audit trail in words (GET /staff/history)', () => {
  it('status_changed { from, to }', () => {
    assert.deepEqual(describeHistory('status_changed', { from: 'active', to: 'suspended' }), { title: 'Status changed', lines: ['From Active to Suspended'] })
  })

  it('role_changed, name_changed, title_changed', () => {
    assert.deepEqual(describeHistory('role_changed', { from: 'paralegal', to: 'supervisor' }).lines, ['From Paralegal to Supervisor'])
    assert.deepEqual(describeHistory('name_changed', { from: 'Obi', to: 'Obinna' }).lines, ['From Obi to Obinna'])
    assert.deepEqual(describeHistory('title_changed', { from: null, to: 'Team Lead' }).lines, ['From none to Team Lead'])
  })

  it('permissions_changed { granted, revoked } uses the plain names', () => {
    const text = describeHistory('permissions_changed', { granted: ['edit_cases', 'mystery_key'], revoked: ['view_staff'] })
    assert.equal(text.title, 'Permissions changed')
    assert.deepEqual(text.lines, ['Allowed: ' + [permissionName('edit_cases'), 'mystery key'].join(', '), `No longer allowed: ${permissionName('view_staff')}`])
  })

  it('created { role, title, is_director }', () => {
    assert.deepEqual(describeHistory('created', { role: 'supervisor', title: 'Director', is_director: true }), {
      title: 'Account created',
      lines: ['Created as a supervisor.', 'Title: Director', 'This account is the Director.'],
    })
    assert.deepEqual(describeHistory('created', { role: 'paralegal', title: null, is_director: false }).lines, ['Created as a paralegal.'])
  })

  it('a change type this app does not know still shows, with its simple values', () => {
    const text = describeHistory('email_changed', { from: 'a@b.c', to: 'd@e.f', nested: { x: 1 } })
    assert.equal(historyActionTitle('email_changed'), 'Email changed')
    assert.equal(text.title, 'Email changed')
    assert.deepEqual(text.lines, ['from: a@b.c', 'to: d@e.f'])
  })

  it('missing or odd details never throw', () => {
    for (const details of [null, undefined, 'x', 3, [], {}]) {
      for (const action of ['created', 'status_changed', 'permissions_changed', 'whatever']) {
        const text = describeHistory(action, details)
        assert.ok(Array.isArray(text.lines))
        assert.ok(text.title.length > 0)
      }
    }
  })
})
