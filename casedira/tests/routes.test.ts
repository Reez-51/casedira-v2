// Run with: npm test   (Node's built-in test runner; no extra dependencies)
import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { PERMISSIONS } from '../src/permissions.ts'
import {
  CASE_LIST_PATHS,
  CASE_SECTIONS,
  PATHS,
  PUBLIC_ROUTES,
  STAFF_ROUTES,
  paramsAreIds,
  returnPathFrom,
} from '../src/routes.ts'

const UUID = '22222222-2222-4222-8222-222222222222'

describe('the route map', () => {
  const paths = [...PUBLIC_ROUTES, ...STAFF_ROUTES].map((r) => r.path)

  it('has no path twice, public or staff', () => {
    assert.equal(new Set(paths).size, paths.length)
  })

  it('has every path in PATHS, and every route path from PATHS', () => {
    const known = new Set<string>(Object.values(PATHS))
    for (const path of paths) assert.ok(known.has(path), `${path} is not in PATHS`)
    // /cases/:caseId is the nested case layout (CASE_SECTIONS), not a StaffRoute.
    const routed = new Set<string>([...paths, PATHS.case])
    for (const path of known) assert.ok(routed.has(path), `${path} is in PATHS but not routed`)
  })

  it('keeps public and staff apart', () => {
    const staff = new Set(STAFF_ROUTES.map((r) => r.path))
    for (const route of PUBLIC_ROUTES) assert.ok(!staff.has(route.path), route.path)
  })

  it('only asks for permissions the backend has', () => {
    const known = new Set<string>(PERMISSIONS)
    for (const route of STAFF_ROUTES) {
      for (const key of [...(route.access?.all ?? []), ...(route.access?.any ?? [])]) {
        assert.ok(known.has(key), `${route.path} asks for unknown permission ${key}`)
      }
    }
  })

  it('has `orOwn` name a real :param of the path', () => {
    for (const route of STAFF_ROUTES) {
      if (route.access?.orOwn) assert.ok(route.path.includes(`:${route.access.orOwn}`), route.path)
    }
  })

  it('names every staff URL param like an id, because params are checked as UUIDs', () => {
    for (const path of [...STAFF_ROUTES.map((r) => r.path), PATHS.case]) {
      for (const [, name] of path.matchAll(/:(\w+)/g)) assert.match(name, /Id$/, `${path} :${name}`)
    }
  })

  it('has one public param, the invitation token, and it is not checked as an id', () => {
    const named = PUBLIC_ROUTES.flatMap((r) => [...r.path.matchAll(/:(\w+)/g)].map((m) => `${r.path} :${m[1]}`))
    assert.deepEqual(named, [`${PATHS.acceptInviteToken} :token`])
  })

  it('draws only the sign-in page itself, and the sign-in family has its card', () => {
    assert.deepEqual(PUBLIC_ROUTES.filter((r) => r.layout === 'self').map((r) => r.path), [PATHS.login])
    assert.ok(PUBLIC_ROUTES.every((r) => r.page !== 'caseList' && r.page !== 'signedOut'))
  })

  it('serves the public website at its own paths, in the site frame, and gives the dashboard its own path', () => {
    const site = PUBLIC_ROUTES.filter((r) => r.layout === 'site').map((r) => r.path).sort()
    assert.deepEqual(
      site,
      [PATHS.landing, PATHS.about, PATHS.features, PATHS.howItWorks, PATHS.contact, PATHS.privacy, PATHS.terms].sort(),
    )
    assert.equal(PATHS.landing, '/')
    assert.notEqual(PATHS.dashboard, PATHS.landing)
    // The landing page is public, never a staff route (a staff route would sit behind the sign-in guard).
    assert.ok(!STAFF_ROUTES.some((r) => r.path === PATHS.landing))
    // The website pages are not backed by the API, so each says so (`api` empty) rather than claiming an endpoint.
    for (const r of PUBLIC_ROUTES.filter((r) => r.layout === 'site')) assert.deepEqual(r.api, [], r.path)
  })

  it('keeps the case list pages in CASE_LIST_PATHS (search jumps to the dashboard from anywhere else)', () => {
    assert.deepEqual([...CASE_LIST_PATHS].sort(), [PATHS.dashboard, PATHS.cases].sort())
  })

  it('sends a redirect route to a real staff page, and only redirect routes carry a target', () => {
    const staff = new Set(STAFF_ROUTES.map((r) => r.path))
    for (const route of [...PUBLIC_ROUTES, ...STAFF_ROUTES]) {
      if (route.page === 'redirect') {
        assert.ok(route.redirectTo && staff.has(route.redirectTo), `${route.path} redirects nowhere`)
        assert.notEqual(route.redirectTo, route.path)
      } else {
        assert.equal(route.redirectTo, undefined, `${route.path} has a redirect target but is not a redirect`)
      }
    }
  })

  it('has no duplicate screens: a built page kind belongs to one route (the case list is shared on purpose)', () => {
    const seen = new Map<string, string>()
    for (const route of [...PUBLIC_ROUTES, ...STAFF_ROUTES]) {
      if (route.page === 'placeholder' || route.page === 'redirect' || route.page === 'caseList') continue
      assert.ok(!seen.has(route.page), `${route.path} and ${seen.get(route.page)} are both ${route.page}`)
      seen.set(route.page, route.path)
    }
  })

  it('puts the overdue badge on one sidebar item only', () => {
    assert.equal(STAFF_ROUTES.filter((r) => r.nav?.overdueBadge).length, 1)
    assert.equal(STAFF_ROUTES.find((r) => r.nav?.overdueBadge)?.path, PATHS.tasks)
  })

  it('has one index section and unique slugs for the case layout', () => {
    assert.equal(CASE_SECTIONS.filter((s) => s.slug === '').length, 1)
    assert.equal(new Set(CASE_SECTIONS.map((s) => s.slug)).size, CASE_SECTIONS.length)
  })
})

describe('paramsAreIds', () => {
  it('accepts UUIDs, in either case, and no params', () => {
    assert.equal(paramsAreIds({}), true)
    assert.equal(paramsAreIds({ caseId: UUID }), true)
    assert.equal(paramsAreIds({ caseId: UUID.toUpperCase() }), true)
  })

  it('rejects anything that cannot be an id, so the server is never asked', () => {
    for (const bad of ['', 'not-a-uuid', 'new', '123', `${UUID}x`, `x${UUID}`, `${UUID}/..`, '<script>']) {
      assert.equal(paramsAreIds({ caseId: bad }), false, bad)
    }
    assert.equal(paramsAreIds({ caseId: undefined }), false)
    assert.equal(paramsAreIds({ caseId: UUID, staffId: 'nope' }), false)
  })

  it('ignores the router catch-all param', () => {
    assert.equal(paramsAreIds({ '*': 'anything/at/all' }), true)
  })
})

describe('returnPathFrom', () => {
  const from = (pathname: unknown, search?: unknown) => ({ from: { pathname, search } })

  it('returns to the page the person was sent away from, with its query', () => {
    assert.equal(returnPathFrom(from('/staff', '?x=1')), '/staff?x=1')
    assert.equal(returnPathFrom(from('/cases/abc/notes', '')), '/cases/abc/notes')
    assert.equal(returnPathFrom(from('/cases')), '/cases')
  })

  it('falls back to the dashboard', () => {
    for (const state of [null, undefined, {}, 'x', 5, { from: null }, { from: {} }, from(42), from(undefined)]) {
      assert.equal(returnPathFrom(state), PATHS.dashboard)
    }
  })

  it('never leaves the site (open redirect)', () => {
    for (const bad of ['//evil.example', '///evil.example', 'https://evil.example/x', 'javascript:alert(1)', 'evil', '\\\\evil']) {
      assert.equal(returnPathFrom(from(bad)), PATHS.dashboard, bad)
    }
  })

  it('never returns to the sign-in or sign-out pages', () => {
    assert.equal(returnPathFrom(from(PATHS.login)), PATHS.dashboard)
    assert.equal(returnPathFrom(from(PATHS.logout)), PATHS.dashboard)
  })

  it('ignores a search that is not a string', () => {
    assert.equal(returnPathFrom(from('/staff', { evil: 1 })), '/staff')
  })
})
