/**
 * The documented `Idempotency-Key` mechanism (OpenAPI: components.parameters.IdempotencyKey).
 *
 * Send a fresh random key for each thing you want done, and the SAME key when you retry it after a
 * lost answer, a timeout or a double click. The server does the work at most once per key and
 * answers a retry with the original response (`Idempotent-Replayed: true`).
 *   - the same key for a DIFFERENT request            -> 422 IDEMPOTENCY_KEY_REUSED
 *   - the same key while the first is still running   -> 409 IDEMPOTENCY_IN_PROGRESS (wait Retry-After, retry the same key)
 *   - only a SUCCESSFUL answer is remembered (1 hour for the public forms, 24 hours for staff);
 *     after an error nothing was done, so fix the request and retry with the SAME key.
 * Keys are 16-128 characters of [A-Za-z0-9_:.-]; a UUID is ideal.
 */

/** The 16 operations that document the header: every one is a POST that creates something. */
const IDEMPOTENT_POSTS: readonly RegExp[] = [
  /^\/staff\/paralegals$/,
  /^\/staff\/supervisors$/,
  /^\/staff\/[^/]+\/resend-invite$/,
  /^\/focus-areas$/,
  /^\/public\/applications\/uploads$/,
  /^\/public\/applications$/,
  /^\/applications\/[^/]+\/invite$/,
  /^\/cases$/,
  /^\/submissions\/[^/]+\/convert$/,
  /^\/cases\/[^/]+\/notes$/,
  /^\/cases\/[^/]+\/parties$/,
  /^\/cases\/[^/]+\/documents\/uploads$/,
  /^\/cases\/[^/]+\/documents$/,
  /^\/cases\/[^/]+\/tasks$/,
  /^\/public\/submissions\/uploads$/,
  /^\/public\/submissions$/,
]

/** Does this request document an `Idempotency-Key`? `path` is the API path, with or without a query. */
export function supportsIdempotency(method: string, path: string): boolean {
  if (method.toUpperCase() !== 'POST') return false
  const clean = path.split(/[?#]/, 1)[0].replace(/\/+$/, '') || '/'
  return IDEMPOTENT_POSTS.some((pattern) => pattern.test(clean))
}

const KEY_PATTERN = /^[A-Za-z0-9_:.-]{16,128}$/

export function isValidIdempotencyKey(key: string): boolean {
  return KEY_PATTERN.test(key)
}

/** A random UUID (v4). `crypto.randomUUID` needs a secure context; the fallback covers plain http dev. */
export function newIdempotencyKey(): string {
  const c = globalThis.crypto
  if (c && typeof c.randomUUID === 'function') return c.randomUUID()
  const bytes = new Uint8Array(16)
  c.getRandomValues(bytes)
  bytes[6] = (bytes[6] & 0x0f) | 0x40
  bytes[8] = (bytes[8] & 0x3f) | 0x80
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
}

/**
 * One key per "thing the person wants done" (one form submission). Hold one per form:
 *
 *   const keys = useRef(createIdempotencyKeeper()).current
 *   await http.post('/cases', body, { idempotencyKey: keys.current() })   // same key on every retry
 *   keys.done()                                                           // after SUCCESS: the next submit is a new thing
 *
 * `current()` returns the same key until `done()`: so a double click, a retry after a timeout, or a
 * resubmit after fixing a validation error all reuse it (the server only remembers successes).
 *
 * "A key stands for ONE request": the same key with a different body is `422 IDEMPOTENCY_KEY_REUSED`.
 * That bites when an answer was lost (the server may have done the work) and the person then edits
 * the form before retrying. Pass `current(fingerprint)`, any string that is the same exactly when the
 * request is the same (e.g. its JSON), and an edited form gets a fresh key while an unchanged one
 * keeps its key. Pass a fingerprint every time, or never.
 */
export function createIdempotencyKeeper(makeKey: () => string = newIdempotencyKey) {
  let key: string | null = null
  let keyFingerprint: string | undefined
  return {
    current(fingerprint?: string): string {
      if (key !== null && fingerprint !== keyFingerprint) key = null
      if (key === null) {
        key = makeKey()
        keyFingerprint = fingerprint
      }
      return key
    },
    done(): void {
      key = null
      keyFingerprint = undefined
    },
  }
}
