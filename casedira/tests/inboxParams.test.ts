// Run with: npm test
// The URL state of the two inboxes (`sub_*` on /submissions, `appl_*` on /applications). The address is
// untrusted input: whatever it holds, the page reads valid values.
import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { applicationListParams, toFilters as toApplicationFilters, toPatch as toApplicationPatch } from '../src/pages/staff/applications/applicationListParams.ts'
import { submissionListParams, toFilters, toPatch } from '../src/pages/staff/submissions/submissionListParams.ts'
import { applyParams, parseParams, toSearch } from '../src/url/params.ts'

const AREA = '3f2b8c1e-9d4a-4f6b-8a2e-1c5d7e9f0a3b'

describe('submissions inbox: the URL', () => {
  it('an empty address is page 1, no filters, the priority order', () => {
    assert.deepEqual(toFilters(parseParams(submissionListParams, '')), {
      page: 1,
      status: null,
      check: null,
      urgent: null,
      safety: null,
      area: null,
      q: '',
      sort: 'priority',
    })
  })

  it('reads every documented filter', () => {
    const f = toFilters(
      parseParams(submissionListParams, `?sub_page=3&sub_status=in_review&sub_check=clear&sub_urgent=yes&sub_safety=no&sub_area=${AREA}&sub_q=land&sub_sort=oldest`),
    )
    assert.deepEqual(f, { page: 3, status: 'in_review', check: 'clear', urgent: 'yes', safety: 'no', area: AREA, q: 'land', sort: 'oldest' })
    assert.equal(toFilters(parseParams(submissionListParams, '?sub_area=none')).area, 'none')
  })

  it('a hostile or broken address becomes the defaults, never an error', () => {
    const f = toFilters(
      parseParams(
        submissionListParams,
        '?sub_page=-5&sub_status=<script>&sub_check=maybe&sub_urgent=1&sub_safety=true&sub_area=../../etc/passwd&sub_sort=random&sub_q=' + 'x'.repeat(500),
      ),
    )
    assert.deepEqual(f, { page: 1, status: null, check: null, urgent: null, safety: null, area: null, q: '', sort: 'priority' })
    assert.equal(toFilters(parseParams(submissionListParams, '?sub_page=99999999999')).page, 100_000) // clamped, not rejected
    assert.equal(toFilters(parseParams(submissionListParams, '?sub_page=abc')).page, 1)
    assert.equal(toFilters(parseParams(submissionListParams, '?sub_area=' + 'a'.repeat(36))).area, 'a'.repeat(36)) // shaped like an id: the server decides
    assert.equal(toFilters(parseParams(submissionListParams, '?sub_area=' + 'a'.repeat(35))).area, null)
  })

  it('a change goes back to page 1 in the same update and leaves the other keys of the address alone', () => {
    const base = '?sub_page=4&sub_status=new&case=NM-101&sub_q=land'
    const next = applyParams(base, submissionListParams, toPatch({ status: 'declined', page: undefined }))
    assert.equal(next.get('sub_status'), 'declined')
    assert.equal(next.has('sub_page'), false) // page 1 is the default: it is left out
    assert.equal(next.get('case'), 'NM-101') // the open case drawer is someone else's key
    assert.equal(next.get('sub_q'), 'land')
  })

  it('clearing a filter removes its key, so links stay short', () => {
    const next = applyParams('?sub_status=new&sub_urgent=yes', submissionListParams, toPatch({ status: null, urgent: null, page: undefined }))
    assert.equal(toSearch(next), '')
    assert.equal(toSearch(applyParams('', submissionListParams, toPatch({ sort: 'priority' }))), '') // the default order is not written
    assert.equal(toSearch(applyParams('', submissionListParams, toPatch({ sort: 'oldest' }))), '?sub_sort=oldest')
  })

  it('"not sure" and a focus area are one choice: setting one replaces the other', () => {
    const none = applyParams(`?sub_area=${AREA}`, submissionListParams, toPatch({ area: 'none' }))
    assert.equal(none.get('sub_area'), 'none')
    const area = applyParams('?sub_area=none', submissionListParams, toPatch({ area: AREA }))
    assert.equal(area.get('sub_area'), AREA)
  })

  it('only the page moves the history (Back steps through pages); filters and search replace the entry', () => {
    assert.equal(submissionListParams.shape.sub_page.history, 'push')
    for (const key of ['sub_status', 'sub_check', 'sub_urgent', 'sub_safety', 'sub_area', 'sub_q', 'sub_sort'] as const) {
      assert.equal(submissionListParams.shape[key].history, 'replace', key)
    }
  })

  it('every key is prefixed: a key belongs to one schema in the whole app (the case list owns `page`)', () => {
    for (const key of Object.keys(submissionListParams.shape)) assert.match(key, /^sub_/)
    for (const key of Object.keys(applicationListParams.shape)) assert.match(key, /^appl_/)
  })
})

describe('applications list: the URL', () => {
  it('an empty address is page 1 and no filters', () => {
    assert.deepEqual(toApplicationFilters(parseParams(applicationListParams, '')), { page: 1, status: null, q: '' })
  })

  it('reads the page, the stage and the search; a bad stage or page is the default', () => {
    assert.deepEqual(toApplicationFilters(parseParams(applicationListParams, '?appl_page=2&appl_status=rejected&appl_q=okafor')), { page: 2, status: 'rejected', q: 'okafor' })
    assert.deepEqual(toApplicationFilters(parseParams(applicationListParams, '?appl_page=0&appl_status=hired&appl_q=' + 'x'.repeat(101))), { page: 1, status: null, q: '' })
  })

  it('a change goes back to page 1 in the same update', () => {
    const next = applyParams('?appl_page=3&appl_q=ng', applicationListParams, toApplicationPatch({ status: 'pending', page: undefined }))
    assert.equal(next.get('appl_status'), 'pending')
    assert.equal(next.has('appl_page'), false)
    assert.equal(next.get('appl_q'), 'ng')
  })

  it('only the page moves the history', () => {
    assert.equal(applicationListParams.shape.appl_page.history, 'push')
    assert.equal(applicationListParams.shape.appl_status.history, 'replace')
    assert.equal(applicationListParams.shape.appl_q.history, 'replace')
  })
})
