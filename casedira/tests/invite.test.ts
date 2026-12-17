// Run with: npm test
// The pure parts of the invitation workflow: the password rules, the invite forms' validation and the
// token check (all from the OpenAPI document), and the sign-in page's "your account is active" state.
import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  DEFAULT_SUPERVISOR_PRESET,
  INVITE_LIMITS,
  INVITE_TOKEN_MAX_LENGTH,
  INVITE_TOKEN_MIN_LENGTH,
  formFieldErrors,
  isPlausibleInviteToken,
  looksLikeEmail,
  validateParalegalInvite,
  validateSupervisorInvite,
} from '../src/forms/invite.ts'
import { PASSWORD_MAX_LENGTH, confirmProblem, passwordChecks, passwordProblem } from '../src/forms/password.ts'
import { activatedEmailFrom } from '../src/routes.ts'

describe('password rules (12-128, upper, lower, number, symbol)', () => {
  const met = (pw: string) => Object.fromEntries(passwordChecks(pw).map((c) => [c.id, c.met]))

  it('lists the five rules, always in the same order', () => {
    assert.deepEqual(passwordChecks('').map((c) => c.id), ['length', 'upper', 'lower', 'number', 'symbol'])
  })

  it('accepts the example the API gives', () => {
    assert.equal(passwordProblem('my-Own-passw0rd-2026!'), null)
  })

  it('names what is missing', () => {
    assert.deepEqual(met('abcdefghijkl'), { length: true, upper: false, lower: true, number: false, symbol: false })
    assert.match(passwordProblem('abcdefghijkl') ?? '', /uppercase letter.*number.*symbol/)
    assert.match(passwordProblem('Short1!') ?? '', /at least 12 characters/i)
  })

  it('needs each of upper, lower, number, symbol', () => {
    assert.notEqual(passwordProblem('ALLUPPERCASE1!'), null) // no lowercase
    assert.notEqual(passwordProblem('alllowercase1!'), null) // no uppercase
    assert.notEqual(passwordProblem('NoNumbersHere!!'), null) // no number
    assert.notEqual(passwordProblem('NoSymbolsHere123'), null) // no symbol
    assert.equal(passwordProblem('Abcdefghij1 '), null) // a space is not a letter or digit: the lenient reading of "symbol"
  })

  it('has a ceiling of 128 characters', () => {
    const base = 'Aa1!'
    assert.equal(passwordProblem(base.repeat(32)), null) // 128
    assert.match(passwordProblem(base.repeat(32) + 'x') ?? '', /at most 128/)
    assert.equal(PASSWORD_MAX_LENGTH, 128)
  })

  it('asks for a password when empty', () => {
    assert.equal(passwordProblem(''), 'Choose a password.')
  })

  it('confirmation must be filled in and equal (case and spaces count)', () => {
    assert.equal(confirmProblem('Abc', 'Abc'), null)
    assert.match(confirmProblem('Abc', 'abc') ?? '', /do not match/)
    assert.match(confirmProblem('Abc', 'Abc ') ?? '', /do not match/)
    assert.match(confirmProblem('Abc', '') ?? '', /again/)
  })
})

describe('isPlausibleInviteToken (16 to 512 characters)', () => {
  it('accepts the length range and refuses outside it', () => {
    assert.equal(isPlausibleInviteToken('b4c0d2e38c5f6071b2c3d4e5f6071829'), true) // the API's example
    assert.equal(isPlausibleInviteToken('x'.repeat(INVITE_TOKEN_MIN_LENGTH)), true)
    assert.equal(isPlausibleInviteToken('x'.repeat(INVITE_TOKEN_MIN_LENGTH - 1)), false)
    assert.equal(isPlausibleInviteToken('x'.repeat(INVITE_TOKEN_MAX_LENGTH)), true)
    assert.equal(isPlausibleInviteToken('x'.repeat(INVITE_TOKEN_MAX_LENGTH + 1)), false)
  })

  it('refuses anything that is not a string, and anything with whitespace', () => {
    for (const bad of [null, undefined, 1234567890123456, {}, [], 'has a space in the middle 1234']) {
      assert.equal(isPlausibleInviteToken(bad), false, String(bad))
    }
  })
})

describe('looksLikeEmail', () => {
  it('wants something@something.tld with no spaces', () => {
    for (const ok of ['a@b.co', 'ngozi@firm.com', 'first.last+tag@sub.example.org']) assert.equal(looksLikeEmail(ok), true, ok)
    for (const bad of ['', 'nobody', 'a@b', '@b.co', 'a@.co', 'a b@c.de', 'a@b c.de']) assert.equal(looksLikeEmail(bad), false, bad)
  })
})

describe('validateParalegalInvite', () => {
  const FA = '3f2b8c1e-9d4a-4f6b-8a2e-1c5d7e9f0a3b'

  it('builds the documented body, trimmed, and leaves out an empty focus_area_ids', () => {
    const r = validateParalegalInvite({ fullName: '  Ngozi Eze ', email: ' ngozi@firm.com ', focusAreaIds: [] }, { mayAssignFocus: false })
    assert.deepEqual(r.errors, {})
    assert.deepEqual(r.body, { full_name: 'Ngozi Eze', email: 'ngozi@firm.com' })
  })

  it('sends focus areas (de-duplicated) when the person may assign them', () => {
    const r = validateParalegalInvite({ fullName: 'Ngozi Eze', email: 'n@f.co', focusAreaIds: [FA, FA] }, { mayAssignFocus: true })
    assert.deepEqual(r.body, { full_name: 'Ngozi Eze', email: 'n@f.co', focus_area_ids: [FA] })
  })

  it('refuses focus areas without manage_paralegal_focus (the API would answer 403)', () => {
    const r = validateParalegalInvite({ fullName: 'Ngozi Eze', email: 'n@f.co', focusAreaIds: [FA] }, { mayAssignFocus: false })
    assert.equal(r.body, null)
    assert.match(r.errors.focus_area_ids ?? '', /permission/)
  })

  it('refuses more than 20 focus areas', () => {
    const many = Array.from({ length: 21 }, (_, i) => `id-${i}`)
    const r = validateParalegalInvite({ fullName: 'Ngozi Eze', email: 'n@f.co', focusAreaIds: many }, { mayAssignFocus: true })
    assert.match(r.errors.focus_area_ids ?? '', /at most 20/)
  })

  it('checks name (2-255) and email (valid, at most 254), one message per field', () => {
    const r = validateParalegalInvite({ fullName: ' x ', email: 'not-an-email', focusAreaIds: [] }, { mayAssignFocus: false })
    assert.equal(r.body, null)
    assert.deepEqual(Object.keys(r.errors).sort(), ['email', 'full_name'])

    const long = validateParalegalInvite(
      { fullName: 'x'.repeat(INVITE_LIMITS.nameMax + 1), email: `${'a'.repeat(250)}@b.co`, focusAreaIds: [] },
      { mayAssignFocus: false },
    )
    assert.match(long.errors.full_name ?? '', /at most 255/)
    assert.match(long.errors.email ?? '', /at most 254/)

    assert.match(validateParalegalInvite({ fullName: 'Ngozi', email: '', focusAreaIds: [] }, { mayAssignFocus: false }).errors.email ?? '', /Enter their email/)
  })
})

describe('validateSupervisorInvite', () => {
  it('builds the documented body: full_name, email, title and an explicit preset', () => {
    const r = validateSupervisorInvite({ fullName: 'Ada Obi', email: 'ada@firm.com', title: ' Team Lead ', preset: DEFAULT_SUPERVISOR_PRESET })
    assert.deepEqual(r.body, { full_name: 'Ada Obi', email: 'ada@firm.com', title: 'Team Lead', preset: 'supervisor_standard' })
    assert.equal(validateSupervisorInvite({ fullName: 'Ada Obi', email: 'ada@firm.com', title: 'Director', preset: 'supervisor_full' }).body?.preset, 'supervisor_full')
  })

  it('needs a title (2-100) and one of the two documented presets', () => {
    const r = validateSupervisorInvite({ fullName: 'Ada Obi', email: 'ada@firm.com', title: '', preset: 'root' })
    assert.equal(r.body, null)
    assert.deepEqual(Object.keys(r.errors).sort(), ['preset', 'title'])
    assert.match(validateSupervisorInvite({ fullName: 'Ada Obi', email: 'a@b.co', title: 'x'.repeat(101), preset: 'supervisor_full' }).errors.title ?? '', /at most 100/)
  })
})

describe('formFieldErrors', () => {
  it('puts the server details on the form fields; a list item error goes on its list', () => {
    assert.deepEqual(formFieldErrors({ email: 'bad', 'focus_area_ids.3': 'not a uuid', 'focus_area_ids.5': 'second' }), {
      email: 'bad',
      focus_area_ids: 'not a uuid',
    })
  })
})

describe('activatedEmailFrom (the sign-in page after an invitation was accepted)', () => {
  it('reads the email accept-invite put in router state', () => {
    assert.equal(activatedEmailFrom({ activated: 'ngozi@firm.com' }), 'ngozi@firm.com')
  })

  it('ignores anything else: no state, other keys, non-strings, non-emails, oversized', () => {
    for (const state of [null, undefined, {}, { from: { pathname: '/cases' } }, { activated: 7 }, { activated: '' }, { activated: 'nope' }, { activated: ['a@b.co'] }, { activated: `${'a'.repeat(250)}@b.co` }]) {
      assert.equal(activatedEmailFrom(state), null, JSON.stringify(state))
    }
  })
})
