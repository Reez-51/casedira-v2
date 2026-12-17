/**
 * The password rules, as the backend's OpenAPI document states them for choosing a password
 * (`POST /auth/accept-invite` and `POST /auth/reset-password` share one schema, `TokenPasswordRequest`):
 * 12 to 128 characters "with an uppercase letter, a lowercase letter, a number and a symbol".
 *
 * Pure (no React), so it is unit-tested. This only helps the person get it right the first time:
 * the SERVER checks the same rules and its answer is final. The document does not define "symbol",
 * so the check here is the lenient reading (anything that is not a letter or a digit): it never
 * refuses a password the server would accept, and a password only the server refuses is shown with
 * the server's own message.
 */

export const PASSWORD_MIN_LENGTH = 12
export const PASSWORD_MAX_LENGTH = 128

export type PasswordRuleId = 'length' | 'upper' | 'lower' | 'number' | 'symbol'

export interface PasswordCheck {
  id: PasswordRuleId
  /** For the checklist next to the field. */
  label: string
  met: boolean
}

/** Each rule of the policy and whether `password` meets it. Always the same five, in the same order. */
export function passwordChecks(password: string): PasswordCheck[] {
  return [
    {
      id: 'length',
      label: `At least ${PASSWORD_MIN_LENGTH} characters`,
      met: password.length >= PASSWORD_MIN_LENGTH && password.length <= PASSWORD_MAX_LENGTH,
    },
    { id: 'upper', label: 'An uppercase letter', met: /\p{Lu}/u.test(password) },
    { id: 'lower', label: 'A lowercase letter', met: /\p{Ll}/u.test(password) },
    { id: 'number', label: 'A number', met: /\p{Nd}/u.test(password) },
    { id: 'symbol', label: 'A symbol, such as ! ? # or -', met: /[^\p{L}\p{N}]/u.test(password) },
  ]
}

/** Why `password` is not acceptable, in a sentence; `null` when it meets every rule. */
export function passwordProblem(password: string): string | null {
  if (password === '') return 'Choose a password.'
  if (password.length > PASSWORD_MAX_LENGTH) return `Use at most ${PASSWORD_MAX_LENGTH} characters.`
  const unmet = passwordChecks(password).filter((check) => !check.met)
  if (unmet.length === 0) return null
  return `Your password needs: ${unmet.map((check) => check.label.toLowerCase()).join('; ')}.`
}

/** The confirm-password field: it must be filled in and match exactly. */
export function confirmProblem(password: string, confirmation: string): string | null {
  if (confirmation === '') return 'Type the password again to confirm it.'
  if (confirmation !== password) return 'The two passwords do not match.'
  return null
}
