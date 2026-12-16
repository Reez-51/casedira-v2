/**
 * The API foundation. Import from here (`'../http'`), not from the files:
 *
 *   http           the client for the configured API (http.get / post / put / patch / delete)
 *   ApiError ...   the error type and its helpers (fieldErrors, userMessage)
 *   idempotency    createIdempotencyKeeper, newIdempotencyKey
 *   files          declareFiles, uploadAll (step 2 of an upload), getFileLink + openFileLink (a download)
 *
 * See docs/api-foundation.md for the contract these implement.
 */
import { createHttpClient } from './client.ts'
import { API_BASE_URL, CONFIG_ISSUES } from './config.ts'

export const http = createHttpClient({
  baseUrl: API_BASE_URL,
  // A browser reports a CORS refusal as "no answer", the same as being offline. The API only answers
  // the websites on its allowed-origins list, so this is the likely cause when the network is fine.
  onNetworkError: (url) =>
    console.warn(
      `[CaseDira] No answer from ${new URL(url, location.href).origin}. If you are online, the browser may have blocked it (CORS): the API only accepts requests from the websites on its allowed list, and ${location.origin} may not be on it. See docs/api-foundation.md.`,
    ),
})

// A deployment that is pointed at the wrong place should say so in the console, once, not fail mysteriously.
for (const issue of CONFIG_ISSUES) {
  ;(issue.level === 'error' ? console.error : console.warn)(`[CaseDira config] ${issue.message}`)
}

export { API_BASE_URL, TURNSTILE_SITE_KEY, CONFIG_ISSUES } from './config.ts'
export {
  createHttpClient,
  isNoStore,
  retryAfterSeconds,
  type CachePolicy,
  type FetchLike,
  type HttpClient,
  type HttpClientOptions,
  type HttpResult,
  type RequestOptions,
} from './client.ts'
export { ApiError, describeFailure, fieldErrors, isApiError, userMessage, waitText, type ApiErrorKind, type FieldError } from './errors.ts'
export { createIdempotencyKeeper, isValidIdempotencyKey, newIdempotencyKey, supportsIdempotency } from './idempotency.ts'
export { buildQuery, type QueryParams } from './query.ts'
export {
  UPLOAD_RULES,
  declareFiles,
  formatBytes,
  isSafeUrl,
  normalizeMime,
  uploadAll,
  uploadToSignedUrl,
  type DeclaredFile,
  type FileLike,
  type FileProblem,
  type UploadProfile,
  type UploadTicket,
} from './files.ts'
export { getFileLink, type FileLink } from './download.ts'
export { openFileLink } from './openFileLink.ts'
