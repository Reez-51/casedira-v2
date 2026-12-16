/**
 * One error type for everything that goes wrong talking to the API, and the plain-language message
 * for each case. Pure (no imports), so the unit tests run it as is.
 *
 * What the API documents (OpenAPI, "Conventions" and the shared responses): a failure is
 * `{ success: false, error: { code, message, details? }, timestamp }`; switch on `code`, never on
 * the message. Statuses used: 400 (VALIDATION_ERROR with `details: [{field, message}]`, INVALID_INPUT),
 * 401 (UNAUTHORIZED, INVALID_TOKEN, TOKEN_EXPIRED, SESSION_EXPIRED, INVALID_CREDENTIALS), 403
 * (INSUFFICIENT_PERMISSIONS, FORBIDDEN, ACCOUNT_SUSPENDED, ACCOUNT_PENDING), 404 (NOT_FOUND, which
 * also means "you may not see it"), 409 (CONFLICT, ALREADY_EXISTS, IDEMPOTENCY_IN_PROGRESS), 413
 * (body over 1 MB), 422 (IDEMPOTENCY_KEY_REUSED: in THIS API 422 is never a form-validation error,
 * that is 400), 429 (RATE_LIMIT_EXCEEDED + Retry-After), 503 (EXTERNAL_SERVICE_ERROR).
 */

export type ApiErrorKind =
  | 'network' // no answer at all: offline, DNS, CORS-blocked, server down
  | 'timeout'
  | 'aborted' // the caller cancelled
  | 'invalid_response' // the answer was not the JSON the API sends (often: a web page, i.e. a wrong API address)
  | 'unauthenticated' // 401: not signed in, bad token, wrong password
  | 'session_expired' // the session is over: sign in again
  | 'forbidden' // 403
  | 'not_found' // 404
  | 'validation' // 400
  | 'conflict' // 409 (not the idempotency one)
  | 'idempotency_in_progress' // 409: the same key is still being processed
  | 'idempotency_key_reused' // 422: the same key was used for a different request
  | 'payload_too_large' // 413
  | 'rate_limited' // 429
  | 'unavailable' // 503: a service we depend on is down
  | 'server' // other 5xx
  | 'upload' // a file could not be sent to storage
  | 'unknown'

export interface FieldError {
  field: string
  message: string
}

export interface ApiErrorExtra {
  /** The server's own message, before it was turned into the friendlier `message`. */
  serverMessage?: string
  /** From `Retry-After` (429, 409 in progress, 503). */
  retryAfterSeconds?: number
}

/** Which kind is this? `status` 0 means "no response". */
export function classify(status: number, code: string): ApiErrorKind {
  if (code === 'NETWORK_ERROR') return 'network'
  if (code === 'TIMEOUT') return 'timeout'
  if (code === 'ABORTED') return 'aborted'
  if (code === 'INVALID_RESPONSE') return 'invalid_response'
  if (code === 'UPLOAD_FAILED' || code === 'UPLOAD_MISMATCH') return 'upload'
  if (code === 'SESSION_EXPIRED' || code === 'TOKEN_EXPIRED') return 'session_expired'
  if (code === 'IDEMPOTENCY_IN_PROGRESS') return 'idempotency_in_progress'
  if (code === 'IDEMPOTENCY_KEY_REUSED') return 'idempotency_key_reused'
  if (status === 400) return 'validation'
  if (status === 401) return 'unauthenticated'
  if (status === 403) return 'forbidden'
  if (status === 404) return 'not_found'
  if (status === 409) return 'conflict'
  if (status === 413) return 'payload_too_large'
  if (status === 422) return 'idempotency_key_reused' // the only documented use of 422
  if (status === 429) return 'rate_limited'
  if (status === 503) return 'unavailable'
  if (status >= 500) return 'server'
  return 'unknown'
}

export class ApiError extends Error {
  code: string
  status: number
  details?: unknown
  kind: ApiErrorKind
  serverMessage?: string
  retryAfterSeconds?: number

  /** `status` 0 = no response. `message` should already be fit to show a person (see describeFailure). */
  constructor(message: string, code: string, status: number, details?: unknown, extra: ApiErrorExtra = {}) {
    super(message)
    this.name = 'ApiError'
    this.code = code
    this.status = status
    this.details = details
    this.kind = classify(status, code)
    this.serverMessage = extra.serverMessage
    this.retryAfterSeconds = extra.retryAfterSeconds
  }
}

export const isApiError = (value: unknown): value is ApiError => value instanceof ApiError

/** `details: [{ field, message }]` as `{ field: message }` (the first message per field). */
export function fieldErrors(error: unknown): Record<string, string> {
  const details = isApiError(error) ? error.details : undefined
  const out: Record<string, string> = {}
  if (!Array.isArray(details)) return out
  for (const item of details) {
    if (item && typeof item === 'object' && typeof item.field === 'string' && typeof item.message === 'string') {
      out[item.field] ??= item.message
    }
  }
  return out
}

/** "30 seconds", "2 minutes": how long to wait, for a person to read. */
export function waitText(seconds: number): string {
  const s = Math.max(1, Math.ceil(seconds))
  if (s < 90) return `${s} second${s === 1 ? '' : 's'}`
  const m = Math.ceil(s / 60)
  return `${m} minute${m === 1 ? '' : 's'}`
}

export interface Failure {
  status: number
  code: string
  /** What the server said (may be missing, or a technical sentence). */
  message?: string
  details?: unknown
  retryAfterSeconds?: number
}

/**
 * The sentence to show a person for a failure. The server's own words are kept where they are
 * written for people (wrong password, "that move is not allowed from the current stage"), and
 * replaced where they are not ("Validation failed", "Route GET /x not found", 5xx text).
 */
export function describeFailure(f: Failure): string {
  const kind = classify(f.status, f.code)
  const server = (f.message ?? '').trim()

  switch (kind) {
    case 'network':
      return "We can't reach the server. Check your connection and try again."
    case 'timeout':
      return 'The server took too long to answer. Try again.'
    case 'aborted':
      return 'The request was cancelled.'
    case 'invalid_response':
      return "The server's answer could not be read. If this keeps happening, the app may be pointed at the wrong server."
    case 'upload':
      return server || 'A file could not be uploaded. Try again.'
    case 'session_expired':
      return 'Your session has ended. Please sign in again.'
    case 'unauthenticated':
      if (f.code === 'INVALID_CREDENTIALS') return server || 'Invalid email or password'
      return 'Please sign in to continue.'
    case 'forbidden':
      if (f.code === 'ACCOUNT_SUSPENDED') return 'This account is suspended. Contact a supervisor.'
      if (f.code === 'ACCOUNT_PENDING') return "This account isn't set up yet. Contact a supervisor."
      if (f.code === 'INSUFFICIENT_PERMISSIONS') return "You don't have permission to do that."
      if (/origin not allowed/i.test(server)) return "This website isn't allowed to use the CaseDira server."
      return server || "You don't have permission to do that."
    case 'not_found':
      return "We couldn't find that. It may have been removed, or you may not have access to it."
    case 'validation': {
      const first = Object.values(fieldErrors(new ApiError('', f.code, f.status, f.details)))[0]
      return first || (server && !/^validation failed$/i.test(server) ? server : 'Some details need fixing.')
    }
    case 'conflict':
      return server || 'That conflicts with the current state. Reload and try again.'
    case 'idempotency_in_progress':
      return 'This is already being processed. Wait a moment before trying again.'
    case 'idempotency_key_reused':
      return 'This request was already used with different details. Reload the form and try again.'
    case 'payload_too_large':
      return 'That is too large to send (over 1 MB of text). Shorten it and try again.'
    case 'rate_limited':
      return f.retryAfterSeconds
        ? `Too many attempts. Try again in ${waitText(f.retryAfterSeconds)}.`
        : 'Too many attempts. Wait a few minutes and try again.'
    case 'unavailable':
      return 'A service CaseDira depends on is temporarily unavailable. Try again shortly.'
    case 'server':
      return 'Something went wrong on our side. Try again in a moment.'
    default:
      return server || `The request failed (${f.status || 'no answer'}).`
  }
}

/** The message for anything caught: an ApiError's own, an Error's, or the fallback. */
export function userMessage(error: unknown, fallback = 'Something went wrong. Try again.'): string {
  if (error instanceof Error && error.message) return error.message
  return fallback
}
