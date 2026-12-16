// Run with: npm test   (Node's built-in test runner; no extra dependencies)
import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { lastPage, pageItems, shownRange } from '../src/pagination.ts'

describe('lastPage', () => {
  it('follows the server, but an empty result still has page 1', () => {
    assert.equal(lastPage({ total_pages: 7 }), 7)
    assert.equal(lastPage({ total_pages: 0 }), 1)
  })
})

describe('shownRange', () => {
  it('numbers the cases on a full page', () => {
    assert.deepEqual(shownRange({ page: 1, limit: 12 }, 12), { from: 1, to: 12 })
    assert.deepEqual(shownRange({ page: 3, limit: 12 }, 12), { from: 25, to: 36 })
  })

  it('is exact on a short last page, because it counts what the server returned', () => {
    assert.deepEqual(shownRange({ page: 5, limit: 12 }, 9), { from: 49, to: 57 })
  })

  it('is 0–0 when nothing came back', () => {
    assert.deepEqual(shownRange({ page: 1, limit: 12 }, 0), { from: 0, to: 0 })
  })
})

describe('pageItems', () => {
  it('shows every page when there are few', () => {
    assert.deepEqual(pageItems(1, 1), [1])
    assert.deepEqual(pageItems(2, 5), [1, 2, 3, 4, 5])
  })

  it('collapses the far pages into gaps', () => {
    assert.deepEqual(pageItems(1, 10), [1, 2, null, 10])
    assert.deepEqual(pageItems(5, 10), [1, null, 4, 5, 6, null, 10])
    assert.deepEqual(pageItems(10, 10), [1, null, 9, 10])
  })

  it('never hides a single page behind a gap', () => {
    assert.deepEqual(pageItems(3, 10), [1, 2, 3, 4, null, 10])
    assert.deepEqual(pageItems(8, 10), [1, null, 7, 8, 9, 10])
  })

  it('always includes the current page, even if it is out of range', () => {
    assert.ok(pageItems(4, 9).includes(4))
    assert.deepEqual(pageItems(99, 3), [1, 2, 3])
    assert.deepEqual(pageItems(-4, 3), [1, 2, 3])
    assert.deepEqual(pageItems(Number.NaN, 3), [1, 2, 3])
  })

  it('draws nothing when there are no pages', () => {
    assert.deepEqual(pageItems(1, 0), [])
    assert.deepEqual(pageItems(1, Number.NaN), [])
  })

  it('widens the window with `siblings`', () => {
    assert.deepEqual(pageItems(6, 12, 2), [1, null, 4, 5, 6, 7, 8, null, 12])
  })
})
