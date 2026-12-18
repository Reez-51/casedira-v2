import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { CONTACT_LIMITS, MAX_MAILTO_LENGTH, buildMailto, validateContact, type ContactValues } from '../src/site/contact.ts'

const ok: ContactValues = {
  name: 'Amina Yusuf',
  email: 'amina@example.org',
  subject: 'Question about legal help',
  message: 'Hello, I would like to know how your team can help with a tenancy matter.',
}

describe('validateContact', () => {
  it('accepts a complete message', () => {
    assert.deepEqual(validateContact(ok), {})
  })

  it('asks for every empty field', () => {
    const errors = validateContact({ name: '', email: '', subject: '', message: '' })
    assert.deepEqual(Object.keys(errors).sort(), ['email', 'message', 'name', 'subject'])
  })

  it('treats spaces only as empty', () => {
    const errors = validateContact({ name: '   ', email: ' ', subject: '\n\t', message: '          ' })
    assert.equal(Object.keys(errors).length, 4)
  })

  it('checks the email', () => {
    for (const bad of ['amina', 'amina@', '@example.org', 'amina@example', 'a b@example.org']) {
      assert.ok(validateContact({ ...ok, email: bad }).email, bad)
    }
    assert.equal(validateContact({ ...ok, email: '  amina@example.org ' }).email, undefined)
    assert.ok(validateContact({ ...ok, email: `${'a'.repeat(250)}@example.org` }).email)
  })

  it('enforces the length limits', () => {
    assert.ok(validateContact({ ...ok, name: 'A' }).name)
    assert.ok(validateContact({ ...ok, name: 'A'.repeat(CONTACT_LIMITS.nameMax + 1) }).name)
    assert.ok(validateContact({ ...ok, subject: 'Hi' }).subject)
    assert.ok(validateContact({ ...ok, subject: 'S'.repeat(CONTACT_LIMITS.subjectMax + 1) }).subject)
    assert.ok(validateContact({ ...ok, message: 'too short' }).message)
    assert.equal(validateContact({ ...ok, message: 'm'.repeat(CONTACT_LIMITS.messageMax) }).message, undefined)
    assert.ok(validateContact({ ...ok, message: 'm'.repeat(CONTACT_LIMITS.messageMax + 1) }).message)
  })

  it('counts a name and subject by their words, not their spacing', () => {
    assert.ok(validateContact({ ...ok, name: ' A \n ' }).name)
  })
})

describe('buildMailto', () => {
  it('writes to the configured address with the subject and a body that carries the name and email', () => {
    const r = buildMailto('help@legal-aid.example.org', ok)
    assert.ok('url' in r)
    const url = new URL(r.url)
    assert.equal(url.protocol, 'mailto:')
    assert.equal(decodeURIComponent(url.pathname), 'help@legal-aid.example.org')
    assert.equal(url.searchParams.get('subject'), ok.subject)
    const body = url.searchParams.get('body') ?? ''
    assert.ok(body.startsWith(ok.message))
    assert.ok(body.includes('Amina Yusuf') && body.includes('amina@example.org'))
  })

  it('cannot be turned into extra headers or recipients through the subject, name or email', () => {
    const r = buildMailto('help@legal-aid.example.org', {
      name: 'Eve\r\nBcc: x@evil.example',
      email: 'eve@example.org',
      subject: 'Hello\r\nBcc: x@evil.example&cc=y@evil.example',
      message: 'A message long enough to pass the check here.',
    })
    assert.ok('url' in r)
    const url = new URL(r.url)
    // Only the two headers we wrote; the injected text stayed inside their values.
    assert.deepEqual([...url.searchParams.keys()].sort(), ['body', 'subject'])
    const subject = url.searchParams.get('subject') ?? ''
    assert.ok(!/[\r\n]/.test(subject))
    assert.equal(url.pathname, 'help@legal-aid.example.org')
    assert.ok(!r.url.includes('\n') && !r.url.includes('\r'))
  })

  it('uses real line breaks in the body (CRLF), so the message keeps its paragraphs', () => {
    const r = buildMailto('a@b.org', { ...ok, message: 'First line.\nSecond line, long enough.' })
    assert.ok('url' in r && r.url.includes('First%20line.%0D%0ASecond'))
  })

  it('refuses rather than truncate a message too long for an email link', () => {
    const r = buildMailto('a@b.org', { ...ok, message: 'é'.repeat(CONTACT_LIMITS.messageMax) })
    assert.ok('error' in r)
    assert.ok(MAX_MAILTO_LENGTH >= 1000)
  })
})
