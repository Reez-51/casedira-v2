import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { resolveSiteConfig, telHref } from '../src/site/resolveSiteConfig.ts'

describe('resolveSiteConfig', () => {
  it('shows nothing when nothing is set (details are never invented)', () => {
    assert.deepEqual(resolveSiteConfig({}), { contactEmail: null, contactPhone: null, contactAddress: null, issues: [] })
    assert.deepEqual(resolveSiteConfig({ VITE_CONTACT_EMAIL: '  ', VITE_CONTACT_PHONE: '', VITE_CONTACT_ADDRESS: '\n' }).issues, [])
  })

  it('accepts a plain email, a phone number and an address', () => {
    const c = resolveSiteConfig({
      VITE_CONTACT_EMAIL: ' help@legal-aid.example.org ',
      VITE_CONTACT_PHONE: '+234 (0) 801-234-5678',
      VITE_CONTACT_ADDRESS: '12 Example Road,\n  Lagos',
    })
    assert.equal(c.contactEmail, 'help@legal-aid.example.org')
    assert.equal(c.contactPhone, '+234 (0) 801-234-5678')
    assert.equal(c.contactAddress, '12 Example Road, Lagos')
    assert.deepEqual(c.issues, [])
  })

  it('refuses an email that could add headers or recipients to a mailto: link', () => {
    for (const bad of ['a@b.org?bcc=x@y.org', 'a@b.org,c@d.org', 'a@b.org&subject=x', 'a b@c.org', 'no-at-sign', 'a@b', '<a@b.org>', 'a@b.org%0Abcc:x', 'mailto:a@b.org']) {
      const c = resolveSiteConfig({ VITE_CONTACT_EMAIL: bad })
      assert.equal(c.contactEmail, null, bad)
      assert.equal(c.issues.length, 1, bad)
    }
  })

  it('refuses a phone number with letters or markup, and a very long address', () => {
    assert.equal(resolveSiteConfig({ VITE_CONTACT_PHONE: 'call me' }).contactPhone, null)
    assert.equal(resolveSiteConfig({ VITE_CONTACT_PHONE: '<script>' }).contactPhone, null)
    assert.equal(resolveSiteConfig({ VITE_CONTACT_ADDRESS: 'x'.repeat(201) }).contactAddress, null)
    assert.equal(resolveSiteConfig({ VITE_CONTACT_ADDRESS: 'x'.repeat(200) }).contactAddress, 'x'.repeat(200))
  })

  it('removes control characters from an address', () => {
    assert.equal(resolveSiteConfig({ VITE_CONTACT_ADDRESS: 'A\u0000B\u0007C' }).contactAddress, 'A B C')
  })

  it('builds a tel: link from digits only', () => {
    assert.equal(telHref('+234 (0) 801-234-5678'), 'tel:+2340801-2345678'.replace('-', ''))
    assert.equal(telHref('020 7946 0000'), 'tel:02079460000')
  })
})
