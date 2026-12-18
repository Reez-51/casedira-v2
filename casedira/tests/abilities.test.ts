// Run with: npm test   (Node's built-in test runner; no extra dependencies)
import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  ABILITIES,
  accessInWords,
  accessOf,
  mayEditCase,
  mayWriteOnCase,
  may,
  navState,
  type AbilityName,
} from '../src/abilities.ts'
import { PERMISSIONS, can, type Access, type Permission } from '../src/permissions.ts'
import { STAFF_ROUTES } from '../src/routes.ts'

const ME = '11111111-1111-4111-8111-111111111111'

/** A person as `GET /auth/me` gives them: a role, and the permissions that are `true`. */
const who = (role: string, granted: readonly Permission[]) => ({
  id: ME,
  role,
  permissions: Object.fromEntries(PERMISSIONS.map((key) => [key, granted.includes(key)])),
})

/* The backend's two supervisor presets (PATCH /staff/{id}/permissions): "standard" is everything except
   `manage_supervisors` (the default), "full" is everything. Nothing documents the default set of a new
   PARALEGAL ("the standard paralegal permissions"), so the paralegal personas below are assumptions. */
const FULL = who('supervisor', PERMISSIONS)
const STANDARD = who('supervisor', PERMISSIONS.filter((key) => key !== 'manage_supervisors'))
const LIMITED_SUPERVISOR = who('supervisor', ['view_all_cases', 'create_cases'])
const BARE_SUPERVISOR = who('supervisor', [])
const PARALEGAL = who('paralegal', [])
const FOCUS_PARALEGAL = who('paralegal', ['view_focus_cases'])
const TRIAGE_PARALEGAL = who('paralegal', ['view_focus_cases', 'view_case_submissions'])

const names = Object.keys(ABILITIES) as AbilityName[]
const KINDS = ['view', 'create', 'edit', 'delete', 'approve', 'manage-users']

describe('the ability table', () => {
  it('asks only for permissions the backend has, with no empty rule', () => {
    const known = new Set<string>(PERMISSIONS)
    for (const name of names) {
      const access: Access = ABILITIES[name].access
      const keys = [...(access.all ?? []), ...(access.any ?? [])]
      assert.ok(keys.length > 0, `${name} asks for nothing: an empty rule denies everyone`)
      assert.ok(!access.all || access.all.length > 0, `${name} has an empty "all"`)
      assert.ok(!access.any || access.any.length > 0, `${name} has an empty "any"`)
      for (const key of keys) assert.ok(known.has(key), `${name} asks for unknown permission ${key}`)
    }
  })

  it('names the documented operations behind each ability, and a kind', () => {
    for (const name of names) {
      const ability = ABILITIES[name]
      assert.ok(KINDS.includes(ability.kind), `${name}: kind ${ability.kind}`)
      assert.ok(ability.summary.length > 10, name)
      assert.ok(ability.operations.length > 0, `${name} enforces nothing`)
      for (const operation of ability.operations) assert.match(operation, /^(GET|POST|PUT|PATCH|DELETE) \/[a-z]/, `${name}: ${operation}`)
    }
  })

  it('does not claim what the backend does not have: no settings, no export, no roles beyond two', () => {
    for (const name of names) assert.doesNotMatch(name, /export|setting|csv|download/i, name)
    for (const name of names) {
      for (const operation of ABILITIES[name].operations) assert.doesNotMatch(operation, /export|settings/i, `${name}: ${operation}`)
    }
  })

  it('leaves out exactly the permissions that no screen asks about, so a new one cannot slip by', () => {
    const used = new Set<string>()
    for (const name of names) {
      const access: Access = ABILITIES[name].access
      for (const key of [...(access.all ?? []), ...(access.any ?? [])]) used.add(key)
    }
    const unused = PERMISSIONS.filter((key) => !used.has(key))
    // view_focus_cases: the server cuts the case list by it, no control depends on it.
    // edit_paralegals: decided per person by `abilitiesOf` in forms/staff.ts (it depends on who is being edited).
    assert.deepEqual(unused, ['edit_paralegals', 'view_focus_cases'])
  })

  it('reads the same through accessOf, may and can', () => {
    for (const name of names) {
      assert.equal(accessOf(name), ABILITIES[name].access)
      for (const person of [FULL, STANDARD, LIMITED_SUPERVISOR, BARE_SUPERVISOR, PARALEGAL]) {
        assert.equal(may(person, name), can(person, ABILITIES[name].access), `${name}`)
      }
      assert.equal(may(null, name), false, `${name} for nobody signed in`)
    }
  })
})

describe('the route map reads the table', () => {
  it('has every route rule come from an ability (a typed-out rule would drift)', () => {
    const rules = new Set(names.map((name) => JSON.stringify(ABILITIES[name].access)))
    for (const route of STAFF_ROUTES) {
      if (!route.access) continue
      const { orOwn, ...rule } = route.access
      void orOwn
      assert.ok(rules.has(JSON.stringify(rule)), `${route.path} has a rule that is in no ability: ${JSON.stringify(rule)}`)
    }
  })

  it('has a sidebar `area` only on a route that has a rule', () => {
    for (const route of STAFF_ROUTES) {
      if (route.nav?.area !== undefined) {
        assert.equal(route.nav.area, 'supervisor', route.path)
        assert.ok(route.access, `${route.path} has an area but is open to everyone`)
      }
    }
  })

  it('has the four supervisor areas, and nothing else, marked', () => {
    const marked = STAFF_ROUTES.filter((r) => r.nav?.area).map((r) => r.label)
    assert.deepEqual(marked, ['Submissions', 'Applications', 'Staff', 'Invite staff'])
  })
})

describe('what the sidebar does, per person', () => {
  const navRoutes = STAFF_ROUTES.filter((route) => route.nav)
  /** What a person sees: label + state, hidden ones left out. */
  const sidebar = (person: Parameters<typeof navState>[0]) =>
    navRoutes
      .map((route) => [route.label, navState(person, route.access, route.nav?.area)] as const)
      .filter(([, state]) => state !== 'hidden')
      .map(([label, state]) => `${label}:${state}`)

  const EVERYONE = [
    'Dashboard',
    'Cases',
    'Tasks',
    'Focus areas',
    'Community members',
    'Intake links',
    'Settings',
    'FAQ',
    'Contact us / Help',
    'Log out',
  ]
  const open = (labels: readonly string[]) => labels.map((label) => `${label}:enabled`)

  it('gives a supervisor with every permission every item', () => {
    for (const person of [FULL, STANDARD]) {
      const items = sidebar(person)
      assert.ok(items.every((item) => item.endsWith(':enabled')), items.join(', '))
      for (const label of ['Submissions', 'Applications', 'Staff', 'Invite staff', ...EVERYONE]) assert.ok(items.includes(`${label}:enabled`), label)
    }
  })

  it('shows a supervisor the supervisor areas their permissions leave out, greyed', () => {
    const items = sidebar(LIMITED_SUPERVISOR)
    for (const label of ['Submissions', 'Applications', 'Staff', 'Invite staff']) assert.ok(items.includes(`${label}:disabled`), label)
    for (const label of EVERYONE) assert.ok(items.includes(`${label}:enabled`), label)
  })

  it('does the same for a supervisor with no permissions at all', () => {
    assert.equal(sidebar(BARE_SUPERVISOR).filter((item) => item.endsWith(':disabled')).length, 4)
  })

  it('hides the supervisor areas from a paralegal who was not granted them', () => {
    for (const person of [PARALEGAL, FOCUS_PARALEGAL]) {
      assert.deepEqual(sidebar(person), open(EVERYONE), 'no greyed items, no supervisor areas')
    }
  })

  it('opens an area for a paralegal who WAS granted what it needs (permissions decide, not the role)', () => {
    const items = sidebar(TRIAGE_PARALEGAL)
    assert.ok(items.includes('Submissions:enabled'))
    for (const label of ['Applications', 'Staff', 'Invite staff']) assert.ok(!items.some((item) => item.startsWith(`${label}:`)), label)
  })

  it('opens the staff list on one permission, the invitation screen on either of two', () => {
    assert.ok(sidebar(who('supervisor', ['view_staff'])).includes('Staff:enabled'))
    assert.ok(sidebar(who('supervisor', ['view_staff'])).includes('Invite staff:disabled'))
    assert.ok(sidebar(who('supervisor', ['onboard_paralegals'])).includes('Invite staff:enabled'))
    assert.ok(sidebar(who('supervisor', ['manage_supervisors'])).includes('Invite staff:enabled'))
  })

  it('never disagrees with `can`: enabled exactly when the person may open the screen', () => {
    const everyone = [FULL, STANDARD, LIMITED_SUPERVISOR, BARE_SUPERVISOR, PARALEGAL, FOCUS_PARALEGAL, TRIAGE_PARALEGAL]
    for (const person of everyone) {
      for (const route of navRoutes) {
        const state = navState(person, route.access, route.nav?.area)
        assert.equal(state === 'enabled', can(person, route.access), `${route.label} for ${person.role}`)
      }
    }
  })

  it('shows nothing to nobody, and never greys something for a role that is not its area', () => {
    for (const route of navRoutes) assert.equal(navState(null, route.access, route.nav?.area), 'hidden', route.label)
    const stranger = who('someone-new', [])
    assert.equal(navState(stranger, accessOf('openStaff'), 'supervisor'), 'hidden')
    assert.equal(navState(stranger, undefined), 'enabled')
  })

  it('treats an item with no rule as open to every signed-in person, whatever the role', () => {
    for (const person of [FULL, PARALEGAL, BARE_SUPERVISOR, who('someone-new', [])]) {
      assert.equal(navState(person, undefined, 'supervisor'), 'enabled')
    }
  })
})

describe('the rules that need the case', () => {
  const noEditing = who('paralegal', [])
  const editorOfFocus = who('supervisor', ['edit_cases'])
  const editorOfAll = who('supervisor', ['edit_cases', 'view_all_cases'])
  const seesAllOnly = who('supervisor', ['view_all_cases'])

  it('lets the case be changed by edit_cases on any case with view_all_cases, otherwise only an assigned one', () => {
    assert.equal(mayEditCase(editorOfAll, false), true)
    assert.equal(mayEditCase(editorOfAll, true), true)
    assert.equal(mayEditCase(editorOfFocus, true), true)
    assert.equal(mayEditCase(editorOfFocus, false), false)
    assert.equal(mayEditCase(seesAllOnly, true), false, 'edit_cases is always needed')
    assert.equal(mayEditCase(noEditing, true), false)
    assert.equal(mayEditCase(null, true), false)
  })

  it('lets notes, tasks, parties and documents be written by an assigned person, or edit_cases with view_all_cases', () => {
    assert.equal(mayWriteOnCase(noEditing, true), true, 'an assigned paralegal needs no permission')
    assert.equal(mayWriteOnCase(noEditing, false), false)
    assert.equal(mayWriteOnCase(editorOfAll, false), true)
    assert.equal(mayWriteOnCase(editorOfFocus, false), false, 'edit_cases alone is not enough on a case that is not theirs')
    assert.equal(mayWriteOnCase(seesAllOnly, false), false)
    assert.equal(mayWriteOnCase(null, true), false)
  })

  it('keeps hiding a document to the supervisor, even for the assigned paralegal', () => {
    assert.equal(may(noEditing, 'hideDocument'), false)
    assert.equal(may(editorOfAll, 'hideDocument'), true)
    assert.equal(may(editorOfFocus, 'hideDocument'), false)
  })
})

describe('the abilities per person (the matrix the screens follow)', () => {
  const grants = (person: ReturnType<typeof who>) => names.filter((name) => may(person, name))

  it('gives a supervisor with every permission every ability', () => {
    assert.deepEqual(grants(FULL), names)
  })

  it('takes only the supervisors\' abilities from the Standard preset', () => {
    assert.deepEqual(
      names.filter((name) => !may(STANDARD, name)),
      ['inviteSupervisor'],
      'Standard is everything except manage_supervisors',
    )
  })

  it('gives a paralegal with no extra permission no ability at all (assigned cases come from the case, not from here)', () => {
    assert.deepEqual(grants(PARALEGAL), [])
    assert.deepEqual(grants(FOCUS_PARALEGAL), [])
  })

  it('needs both permissions to convert a submission: triage alone, or creating alone, is not enough', () => {
    assert.equal(may(who('supervisor', ['manage_case_submissions']), 'convertSubmission'), false)
    assert.equal(may(who('supervisor', ['create_cases']), 'convertSubmission'), false)
    assert.equal(may(who('supervisor', ['manage_case_submissions', 'create_cases']), 'convertSubmission'), true)
  })

  it('needs both to invite an applicant', () => {
    assert.equal(may(who('supervisor', ['manage_paralegal_applications']), 'inviteApplicant'), false)
    assert.equal(may(who('supervisor', ['onboard_paralegals']), 'inviteApplicant'), false)
    assert.equal(may(who('supervisor', ['manage_paralegal_applications', 'onboard_paralegals']), 'inviteApplicant'), true)
  })

  it('lets reading a submission list or an application list ride on either permission, writing on the manage one only', () => {
    assert.equal(may(who('supervisor', ['view_case_submissions']), 'openSubmissions'), true)
    assert.equal(may(who('supervisor', ['view_case_submissions']), 'triageSubmission'), false)
    assert.equal(may(who('supervisor', ['view_paralegal_applications']), 'openApplications'), true)
    assert.equal(may(who('supervisor', ['view_paralegal_applications']), 'reviewApplication'), false)
  })
})

describe('accessInWords', () => {
  it('says nothing for no rule', () => {
    assert.equal(accessInWords(undefined), '')
  })

  it('words one rule, an all rule and an any rule', () => {
    assert.equal(accessInWords({ all: ['view_staff'] }), 'See the team and staff profiles')
    assert.equal(accessInWords({ all: ['create_cases', 'view_all_cases'] }), 'Open new cases and See every case')
    assert.equal(accessInWords({ any: ['onboard_paralegals', 'manage_supervisors'] }), 'Invite paralegals or Invite and manage supervisors')
  })

  it('can add the keys, for the page that tells a person what to ask for', () => {
    assert.equal(accessInWords({ all: ['view_staff'] }, { keys: true }), 'See the team and staff profiles (view_staff)')
  })

  it('joins an all and an any rule', () => {
    const access: Access = { all: ['view_staff'], any: ['edit_paralegals', 'manage_supervisors'] }
    assert.equal(
      accessInWords(access),
      'See the team and staff profiles, and Edit paralegal profiles or Invite and manage supervisors',
    )
  })
})
