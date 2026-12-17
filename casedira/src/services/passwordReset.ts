import type { HttpClient } from '../http/client.ts'

/**
 * The two calls of the password-reset workflow (no login), and nothing else. No React; it takes the
 * HTTP client as an argument, so the unit tests drive it with a fake server.
 *
 *   POST /auth/forgot-password   email a reset link. ALWAYS answers the same way (200 `{ message }`),
 *                                whether or not an account exists, even when throttled. CAPTCHA.
 *   POST /auth/reset-password    choose a new password with the emailed link's token. The link works
 *                                ONCE; success signs the person out everywhere. `400 INVALID_TOKEN` is
 *                                an invalid, used or expired link; a bad password is `400 VALIDATION_ERROR`
 *                                BEFORE the link is used up.
 *
 * Neither call sends an access token, refreshes one, or carries an Idempotency-Key (neither is one of
 * the documented keyed POSTs). The token and the password are never logged or kept.
 */
const PUBLIC = { auth: false, refreshOnExpiry: false, idempotencyKey: false } as const

export function createPasswordResetApi(client: HttpClient) {
  return {
    /** `captchaToken` is the Turnstile token ("required in production"); it is single-use. */
    async forgotPassword(email: string, captchaToken: string | undefined, signal?: AbortSignal): Promise<void> {
      await client.post(
        '/auth/forgot-password',
        { email: email.trim(), ...(captchaToken ? { captcha_token: captchaToken } : {}) },
        { ...PUBLIC, signal },
      )
    },

    async resetPassword(token: string, newPassword: string, signal?: AbortSignal): Promise<void> {
      await client.post('/auth/reset-password', { token, new_password: newPassword }, { ...PUBLIC, signal })
    },
  }
}

export type PasswordResetApi = ReturnType<typeof createPasswordResetApi>
