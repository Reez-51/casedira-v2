/**
 * The HTTP client: the one place that talks to the CaseDira API. Framework-free and given its
 * `fetch`, so the unit tests drive it with a fake server (tests/httpClient.test.ts).
 *
 * What it does, all taken from the OpenAPI document:
 *  - JSON in and out, `credentials: 'include'` (the refresh token is an httpOnly cookie),
 *    `Authorization: Bearer <access token>` when it holds one (the token lives in memory only).
 *  - Unwraps `{ success: true, data }`; turns `{ success: false, error }` into an ApiError.
 *  - `401 TOKEN_EXPIRED`: calls `POST /auth/refresh` ONCE (shared by every request that expired at
 *    the same time, because the refresh token rotates) and retries the request ONCE.
 *  - `Idempotency-Key` on the 16 operations that document it, and the documented reaction to
 *    `409 IDEMPOTENCY_IN_PROGRESS` (wait Retry-After, retry the same key).
 *  - `cache: 'no-store'` on every call by default: the answers hold personal data about people who
 *    asked for legal help. (Only the public focus-area list may be cached; pass `cache` for that.)
 *  - A timeout, and the caller's AbortSignal.
 */
import { ApiError, describeFailure } from './errors.ts'
import { newIdempotencyKey, supportsIdempotency } from './idempotency.ts'
import { buildQuery, type QueryParams } from './query.ts'

export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'
/** The browser's `RequestCache` values (spelled out so this file does not need the DOM types). */
export type CachePolicy = 'default' | 'no-store' | 'reload' | 'no-cache' | 'force-cache' | 'only-if-cached'
export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>

export interface HttpClientOptions {
  /** `https://host/api/v1`, or a path such as `/api/v1` when a proxy forwards it. */
  baseUrl: string
  /** Default: the global `fetch`. */
  fetch?: FetchLike
  /** Per request, milliseconds. Default 30 000. */
  timeoutMs?: number
  /** Called when the server says the session is over (the refresh was refused). */
  onSessionExpired?: (error: ApiError) => void
  /** Called with the URL when a request got no answer at all (offline, or blocked by the browser, e.g. CORS). */
  onNetworkError?: (url: string) => void
  /** Waits; replaced in tests. Rejects with an ABORTED ApiError when the signal fires. */
  sleep?: (ms: number, signal?: AbortSignal) => Promise<void>
  newKey?: () => string
  /** How many times to wait out `409 IDEMPOTENCY_IN_PROGRESS`. Default 2. */
  maxInProgressRetries?: number
}

export interface RequestOptions {
  query?: QueryParams | object
  /** JSON body. POST/PUT/PATCH always send one (`{}` when omitted: the API requires a body on every POST). */
  body?: unknown
  signal?: AbortSignal
  timeoutMs?: number
  headers?: Record<string, string>
  /** Send the access token. Default true (when one is held). */
  auth?: boolean
  /**
   * `undefined`: the client adds a fresh key on the documented operations. A string: use that key
   * (hold one per form with createIdempotencyKeeper so a retry reuses it). `false`: send none.
   */
  idempotencyKey?: string | false
  /** Default 'no-store'. */
  cache?: CachePolicy
  /** Refresh and retry once on TOKEN_EXPIRED. Default true. */
  refreshOnExpiry?: boolean
}

export interface HttpResult<T> {
  data: T
  status: number
  headers: Headers
  /** The server answered from the first run of this Idempotency-Key (`Idempotent-Replayed: true`). */
  replayed: boolean
}

const DEFAULT_TIMEOUT_MS = 30_000

const defaultSleep = (ms: number, signal?: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    if (signal?.aborted) return reject(new ApiError(describeFailure({ status: 0, code: 'ABORTED' }), 'ABORTED', 0))
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort)
      resolve()
    }, ms)
    const onAbort = () => {
      clearTimeout(timer)
      reject(new ApiError(describeFailure({ status: 0, code: 'ABORTED' }), 'ABORTED', 0))
    }
    signal?.addEventListener('abort', onAbort, { once: true })
  })

/** `Retry-After` is whole seconds or an HTTP date; `RateLimit-Reset` (seconds) is the fallback. */
export function retryAfterSeconds(headers: Headers, now = Date.now()): number | undefined {
  const raw = headers.get('retry-after')
  if (raw) {
    const n = Number(raw)
    if (Number.isFinite(n) && n >= 0) return Math.ceil(n)
    const at = Date.parse(raw)
    if (!Number.isNaN(at)) return Math.max(0, Math.ceil((at - now) / 1000))
  }
  const reset = Number(headers.get('ratelimit-reset'))
  return Number.isFinite(reset) && reset > 0 ? Math.ceil(reset) : undefined
}

/** Does this response carry `Cache-Control: no-store`? (The API sends it on tokens and personal data.) */
export function isNoStore(headers: Headers): boolean {
  return (headers.get('cache-control') ?? '').toLowerCase().split(',').map((d) => d.trim()).includes('no-store')
}

/** The access token a request was sent with, so a TOKEN_EXPIRED answer can tell "mine" from "already refreshed". */
const sentTokenOf = new WeakMap<ApiError, string | null>()

const failure = (status: number, code: string, message?: string, details?: unknown, retry?: number) =>
  new ApiError(describeFailure({ status, code, message, details, retryAfterSeconds: retry }), code, status, details, {
    serverMessage: message,
    retryAfterSeconds: retry,
  })

export function createHttpClient(options: HttpClientOptions) {
  const base = options.baseUrl.replace(/\/+$/, '')
  const doFetch: FetchLike = options.fetch ?? ((input, init) => globalThis.fetch(input, init))
  const sleep = options.sleep ?? defaultSleep
  const makeKey = options.newKey ?? newIdempotencyKey
  const maxInProgress = options.maxInProgressRetries ?? 2
  const defaultTimeout = options.timeoutMs ?? DEFAULT_TIMEOUT_MS

  /* ---- the session: the access token is held here, in memory, and nowhere else ---- */
  let token: string | null = null
  const getToken = () => token
  const setToken = (next: string | null) => {
    token = next
  }

  /** One round trip. Throws ApiError for anything that is not a 2xx with the documented body. */
  async function once<T>(method: HttpMethod, path: string, opts: RequestOptions, key: string | undefined) {
    const cleanPath = path.startsWith('/') ? path : `/${path}`
    const query = buildQuery(opts.query)
    const url = `${base}${cleanPath}${query ? `${cleanPath.includes('?') ? '&' : '?'}${query}` : ''}`

    const headers: Record<string, string> = { Accept: 'application/json', ...opts.headers }
    const sendsBody = method === 'POST' || method === 'PUT' || method === 'PATCH' || opts.body !== undefined
    let body: string | undefined
    if (sendsBody) {
      headers['Content-Type'] = 'application/json'
      body = JSON.stringify(opts.body ?? {})
    }
    const sentToken = opts.auth === false ? null : token
    if (sentToken) headers.Authorization = `Bearer ${sentToken}`
    if (key) headers['Idempotency-Key'] = key

    // The caller's signal and our timeout both abort the same request.
    const controller = new AbortController()
    let timedOut = false
    const timer = setTimeout(() => {
      timedOut = true
      controller.abort()
    }, opts.timeoutMs ?? defaultTimeout)
    const onCallerAbort = () => controller.abort()
    if (opts.signal?.aborted) controller.abort()
    else opts.signal?.addEventListener('abort', onCallerAbort, { once: true })

    let response: Response
    let text: string
    try {
      response = await doFetch(url, {
        method,
        headers,
        body,
        credentials: 'include',
        cache: opts.cache ?? 'no-store',
        signal: controller.signal,
      })
      text = await response.text()
    } catch {
      if (timedOut) throw failure(0, 'TIMEOUT')
      if (controller.signal.aborted) throw failure(0, 'ABORTED')
      options.onNetworkError?.(url)
      throw failure(0, 'NETWORK_ERROR')
    } finally {
      clearTimeout(timer)
      opts.signal?.removeEventListener('abort', onCallerAbort)
    }

    const retry = retryAfterSeconds(response.headers)
    let json: unknown = null
    let parsed = true
    if (text) {
      try {
        json = JSON.parse(text)
      } catch {
        parsed = false
      }
    }

    if (!response.ok) {
      const err = (json as { error?: { code?: unknown; message?: unknown; details?: unknown } } | null)?.error
      const code = typeof err?.code === 'string' ? err.code : `HTTP_${response.status}`
      const message = typeof err?.message === 'string' ? err.message : undefined
      const e = failure(response.status, code, message, err?.details, retry)
      sentTokenOf.set(e, sentToken)
      throw e
    }

    if (!parsed) throw failure(response.status, 'INVALID_RESPONSE')

    let data: unknown = json
    if (json && typeof json === 'object' && 'success' in json) {
      const envelope = json as { success: boolean; data?: unknown }
      if (!envelope.success) throw failure(response.status, 'REQUEST_REJECTED', 'The server rejected the request.')
      data = envelope.data
    }

    return {
      data: data as T,
      status: response.status,
      headers: response.headers,
      replayed: response.headers.get('idempotent-replayed') === 'true',
    } satisfies HttpResult<T>
  }

  /* ---- refresh: one at a time ---- */
  let refreshing: Promise<string> | null = null

  /**
   * `POST /auth/refresh` with the httpOnly cookie. The refresh token ROTATES, so two refreshes at
   * once could present a used token: concurrent callers share one call. Throws on failure; if the
   * server ended the session (401 SESSION_EXPIRED, 403) the token is dropped and `onSessionExpired` runs.
   */
  function refresh(): Promise<string> {
    refreshing ??= (async () => {
      try {
        const { data } = await once<{ access_token?: string }>('POST', '/auth/refresh', { auth: false, idempotencyKey: false }, undefined)
        if (!data?.access_token) throw failure(200, 'INVALID_RESPONSE')
        token = data.access_token
        return data.access_token
      } catch (error) {
        if (error instanceof ApiError && (error.status === 401 || error.status === 403)) {
          token = null
          options.onSessionExpired?.(error)
        }
        throw error
      } finally {
        refreshing = null
      }
    })()
    return refreshing
  }

  /** Every request goes through here: the documented retries, and nothing else. */
  async function requestFull<T = unknown>(method: HttpMethod, path: string, opts: RequestOptions = {}) {
    const key =
      opts.idempotencyKey === false
        ? undefined
        : (opts.idempotencyKey ?? (supportsIdempotency(method, path) ? makeKey() : undefined))

    let expiryRetried = false
    let networkRetried = false
    let inProgressRetries = 0

    for (;;) {
      try {
        return await once<T>(method, path, opts, key)
      } catch (error) {
        if (!(error instanceof ApiError)) throw error

        // The access token expired: get a new one (once, shared) and send the request again (once).
        if (error.code === 'TOKEN_EXPIRED' && opts.refreshOnExpiry !== false && !expiryRetried) {
          expiryRetried = true
          const sent = sentTokenOf.get(error)
          // Someone else already refreshed while this request was in flight: just send it again.
          if (!sent || token === sent) await refresh()
          continue
        }

        // Another request with this key is still running: wait as told, ask again with the SAME key.
        if (error.kind === 'idempotency_in_progress' && key && inProgressRetries < maxInProgress) {
          inProgressRetries++
          const seconds = Math.min(Math.max(error.retryAfterSeconds ?? 1, 1), 10)
          await sleep(seconds * 1000, opts.signal)
          continue
        }

        // The answer may have been lost on the way back. With a key, asking again is safe: once.
        if (error.kind === 'network' && key && !networkRetried) {
          networkRetried = true
          await sleep(400, opts.signal)
          continue
        }

        throw error
      }
    }
  }

  const request = async <T = unknown>(method: HttpMethod, path: string, opts?: RequestOptions) =>
    (await requestFull<T>(method, path, opts)).data

  return {
    baseUrl: base,
    getToken,
    setToken,
    refresh,
    requestFull,
    request,
    get: <T = unknown>(path: string, opts?: RequestOptions) => request<T>('GET', path, opts),
    post: <T = unknown>(path: string, body?: unknown, opts?: RequestOptions) => request<T>('POST', path, { ...opts, body }),
    put: <T = unknown>(path: string, body?: unknown, opts?: RequestOptions) => request<T>('PUT', path, { ...opts, body }),
    patch: <T = unknown>(path: string, body?: unknown, opts?: RequestOptions) => request<T>('PATCH', path, { ...opts, body }),
    delete: <T = unknown>(path: string, opts?: RequestOptions) => request<T>('DELETE', path, opts),
  }
}

export type HttpClient = ReturnType<typeof createHttpClient>
