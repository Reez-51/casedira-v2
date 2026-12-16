// Run with: npm test   (Node's built-in test runner; no extra dependencies)
import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { readFragmentToken } from '../src/fragmentToken.ts'

describe('readFragmentToken', () => {
  it('reads the token from the #fragment of an emailed link', () => {
    assert.equal(readFragmentToken('#token=abc123'), 'abc123')
    assert.equal(readFragmentToken('token=abc123'), 'abc123')
  })

  it('decodes it, and ignores other fragment parameters', () => {
    assert.equal(readFragmentToken('#token=a%2Bb%3D&x=1'), 'a+b=')
    assert.equal(readFragmentToken('#x=1&token=abc'), 'abc')
  })

  it('is null when there is no usable token', () => {
    assert.equal(readFragmentToken(''), null)
    assert.equal(readFragmentToken('#'), null)
    assert.equal(readFragmentToken('#token='), null)
    assert.equal(readFragmentToken('#other=abc'), null)
    assert.equal(readFragmentToken('#abc'), null)
  })

  it('refuses an absurdly long token instead of keeping it', () => {
    assert.equal(readFragmentToken(`#token=${'a'.repeat(2048)}`)?.length, 2048)
    assert.equal(readFragmentToken(`#token=${'a'.repeat(2049)}`), null)
  })
})
