// Run with: npm test   (Node's built-in test runner; no extra dependencies)
import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  applyParams,
  changedKeys,
  defineParams,
  param,
  parseParams,
  pickParams,
  toSearch,
  withParams,
} from '../src/url/params.ts'

// Each test file-level schema uses unique key names (the engine enforces one owner per key).
const filters = defineParams('t-filters', {
  q: param.string(''),
  page: param.int(1, { min: 1, max: 1000, history: 'push' }),
  sort: param.oneOf(['new', 'old'], 'new'),
  mine: param.bool(false),
  tag: param.list<string>([], { max: 3 }),
  caseId: param.string(null, { pattern: /^[\w-]+$/, maxLength: 20 }),
})

describe('parsing: a URL is untrusted input', () => {
  it('returns every default for an empty query string', () => {
    assert.deepEqual(parseParams(filters, ''), {
      q: '', page: 1, sort: 'new', mine: false, tag: [], caseId: null,
    })
  })

  it('reads valid values of every type', () => {
    const v = parseParams(filters, '?q=land+dispute&page=4&sort=old&mine=1&tag=a&tag=b&caseId=NM-101')
    assert.deepEqual(v, { q: 'land dispute', page: 4, sort: 'old', mine: true, tag: ['a', 'b'], caseId: 'NM-101' })
  })

  it('falls back to the default for invalid values instead of throwing', () => {
    const v = parseParams(filters, '?page=abc&sort=hax&mine=maybe&caseId=<script>')
    assert.equal(v.page, 1)
    assert.equal(v.sort, 'new')
    assert.equal(v.mine, false)
    assert.equal(v.caseId, null)
  })

  it('rejects over-long strings', () => {
    assert.equal(parseParams(filters, `?caseId=${'a'.repeat(21)}`).caseId, null)
    assert.equal(parseParams(filters, `?q=${'a'.repeat(201)}`).q, '')
    assert.equal(parseParams(filters, `?q=${'a'.repeat(200)}`).q.length, 200)
  })

  it('clamps out-of-range ints and rejects non-integers / huge numbers', () => {
    assert.equal(parseParams(filters, '?page=0').page, 1)
    assert.equal(parseParams(filters, '?page=-5').page, 1)
    assert.equal(parseParams(filters, '?page=999999').page, 1000)
    assert.equal(parseParams(filters, '?page=1.5').page, 1)
    assert.equal(parseParams(filters, '?page=1e3').page, 1)
    assert.equal(parseParams(filters, '?page=99999999999999999999').page, 1)
  })

  it('accepts true/false/1/0 for booleans', () => {
    for (const [raw, want] of [['1', true], ['true', true], ['0', false], ['false', false]] as const) {
      assert.equal(parseParams(filters, `?mine=${raw}`).mine, want)
    }
  })

  it('uses the first value when a scalar key is repeated', () => {
    assert.equal(parseParams(filters, '?sort=old&sort=new').sort, 'old')
  })

  it('lists: drops duplicates and invalid items, and caps the length', () => {
    assert.deepEqual(parseParams(filters, '?tag=a&tag=a&tag=b&tag=c&tag=d').tag, ['a', 'b', 'c'])
    const onlyColours = defineParams('t-colours', { colour: param.list(['red'], { allowed: ['red', 'blue'] as const }) })
    assert.deepEqual(parseParams(onlyColours, '?colour=blue&colour=green').colour, ['blue'])
    assert.deepEqual(parseParams(onlyColours, '?colour=green').colour, ['red'], 'all invalid -> default')
  })

  it('does not throw on malformed percent-encoding or odd input', () => {
    assert.doesNotThrow(() => parseParams(filters, '?q=%E0%A4%A&page=%&=&&&caseId=%00'))
    assert.doesNotThrow(() => parseParams(filters, '?' + '&'.repeat(5000)))
  })
})

describe('writing: canonical, minimal URLs', () => {
  it('omits values equal to their default', () => {
    assert.equal(withParams('', filters, { page: 1, q: '', sort: 'new', mine: false }), '')
  })

  it('writes non-default values', () => {
    assert.equal(withParams('', filters, { page: 3 }), '?page=3')
    assert.equal(withParams('', filters, { mine: true }), '?mine=1')
    assert.equal(withParams('', filters, { tag: ['a', 'b'] }), '?tag=a&tag=b')
  })

  it('resets a param (undefined or its default) by removing it', () => {
    assert.equal(withParams('?page=3&q=x', filters, { page: undefined }), '?q=x')
    assert.equal(withParams('?page=3&q=x', filters, { q: '' }), '?page=3')
    assert.equal(withParams('?caseId=NM-1', filters, { caseId: null }), '')
  })

  it('never touches params it does not own, and keeps their position', () => {
    assert.equal(withParams('?utm=abc&page=2&other=1', filters, { page: 5 }), '?utm=abc&page=5&other=1')
    assert.equal(withParams('?utm=abc', filters, { q: 'x' }), '?utm=abc&q=x')
  })

  it('ignores patch keys that are not in the schema', () => {
    assert.equal(withParams('?a=1', filters, { bogus: 'x' } as never), '?a=1')
  })

  it('is a true no-op (same string) when nothing changes, even if the value is repeated', () => {
    const url = '?q=x&page=3'
    assert.equal(withParams(url, filters, { q: 'x', page: 3 }), url)
    assert.equal(applyParams(url, filters, {}).toString(), 'q=x&page=3')
  })

  it('normalises invalid patch values so the URL always reads back identically', () => {
    assert.equal(withParams('', filters, { page: 0 }), '') // 0 clamps to 1 (the default) -> omitted
    assert.equal(withParams('', filters, { page: 5000 }), '?page=1000')
    assert.equal(withParams('', filters, { caseId: '<script>' }), '') // fails the pattern -> default
    assert.equal(withParams('', filters, { sort: 'hax' as never }), '')
  })

  it('writes the same URL whatever order the patch keys were written in', () => {
    const a = withParams('', filters, { q: 'one', page: 4, mine: true })
    const b = withParams('', filters, { mine: true, page: 4, q: 'one' })
    assert.equal(a, b)
    assert.equal(a, '?q=one&page=4&mine=1') // schema order: q, page, sort, mine, ...
  })

  it('applies several keys in one patch', () => {
    assert.equal(withParams('?page=9', filters, { page: 1, q: 'a b' }), '?q=a+b')
  })

  it('replaces a multi-value key cleanly', () => {
    assert.equal(withParams('?tag=a&tag=b&x=1', filters, { tag: ['z'] }), '?tag=z&x=1')
    assert.equal(withParams('?tag=a&tag=b', filters, { tag: [] }), '')
  })

  it('does not mutate the input URLSearchParams', () => {
    const input = new URLSearchParams('?page=2')
    applyParams(input, filters, { page: 3 })
    assert.equal(input.toString(), 'page=2')
  })

  it('toSearch adds "?" only when there is something to write', () => {
    assert.equal(toSearch(new URLSearchParams()), '')
    assert.equal(toSearch(new URLSearchParams('a=1')), '?a=1')
  })
})

describe('round trip', () => {
  it('parse(write(v)) === v for a spread of valid values', () => {
    const samples = [
      { q: 'hello world & more=stuff', page: 7, sort: 'old', mine: true, tag: ['x', 'y'], caseId: 'NM-101' },
      { q: 'üñíçødé ✓', page: 1000, sort: 'new', mine: false, tag: [], caseId: null },
      { q: '%/?#+=', page: 2, sort: 'old', mine: true, tag: ['a b', 'c&d'], caseId: 'a_b-c' },
    ] as const
    for (const sample of samples) {
      const search = withParams('', filters, sample as never)
      assert.deepEqual(parseParams(filters, search), sample, `failed for ${search}`)
    }
  })
})

describe('helpers', () => {
  it('pickParams keeps only this schema\'s keys', () => {
    assert.equal(pickParams(filters, '?utm=1&page=2&zzz=3&q=x').toString(), 'q=x&page=2')
  })

  it('changedKeys reports which params differ', () => {
    const a = parseParams(filters, '?page=2&q=x')
    const b = parseParams(filters, '?page=3&q=x')
    assert.deepEqual(changedKeys(filters, a, b), ['page'])
    assert.deepEqual(changedKeys(filters, a, a), [])
  })

  it('exposes each param\'s history mode', () => {
    assert.equal(filters.shape.page.history, 'push')
    assert.equal(filters.shape.q.history, 'replace')
  })
})

describe('schema registry', () => {
  it('throws when two schemas try to own the same key', () => {
    defineParams('t-owner-a', { shared: param.string('') })
    assert.throws(
      () => defineParams('t-owner-b', { shared: param.string('') }),
      /already owned by schema "t-owner-a"/,
    )
  })

  it('allows the SAME schema to be defined again (hot reload) and to change its keys', () => {
    defineParams('t-hmr', { first: param.string('') })
    assert.doesNotThrow(() => defineParams('t-hmr', { first: param.string('') }))
    defineParams('t-hmr', { second: param.string('') }) // "first" is released...
    assert.doesNotThrow(() => defineParams('t-hmr-taker', { first: param.string('') })) // ...and free again
  })

  it('rejects invalid param names', () => {
    assert.throws(() => defineParams('t-bad', { 'no spaces': param.string('') }), /Invalid URL param name/)
    assert.throws(() => defineParams('t-bad2', { '1abc': param.string('') }), /Invalid URL param name/)
  })

  it('freezes schemas and list defaults', () => {
    assert.ok(Object.isFrozen(filters))
    assert.ok(Object.isFrozen(filters.shape))
    assert.ok(Object.isFrozen(filters.shape.tag.default))
  })
})

describe('regexp safety', () => {
  it('a /g pattern does not make validation flip-flop between calls', () => {
    const s = defineParams('t-regexp', { code: param.string(null, { pattern: /^[a-z]+$/g }) })
    for (let i = 0; i < 4; i++) assert.equal(parseParams(s, '?code=abc').code, 'abc')
  })
})
