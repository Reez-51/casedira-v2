/**
 * What the two public upload flows (case submission, paralegal application) share: reading the
 * upload links the API answers with, and sending the files one by one so the screen can show the
 * state of EACH file. No React, and the actual sending is handed in, so the unit tests use a fake.
 *
 * The flow (OpenAPI: `POST /public/submissions/uploads`, `POST /public/applications/uploads`):
 *   1. declare the files -> one single-use upload link per file (valid 2 hours)
 *   2. PUT each file to its link (the storage service, not the API: no token, no cookies)
 *   3. register them with the form, sending back each `path` unchanged
 */
import { ApiError, describeFailure, userMessage } from '../http/errors.ts'
import type { UploadTicket } from '../http/files.ts'

/** The API's answer was not what its document says: say so instead of guessing. */
export const invalidResponse = () =>
  new ApiError(describeFailure({ status: 200, code: 'INVALID_RESPONSE' }), 'INVALID_RESPONSE', 200)

/** The `files` list of an uploads answer, or `null` if any entry is not what the document describes. */
export function parseTickets(raw: unknown): UploadTicket[] | null {
  if (!Array.isArray(raw)) return null
  const tickets: UploadTicket[] = []
  for (const item of raw) {
    if (!item || typeof item !== 'object') return null
    const r = item as Record<string, unknown>
    const upload = r.upload && typeof r.upload === 'object' ? (r.upload as Record<string, unknown>) : null
    if (
      typeof r.file_id !== 'string' ||
      typeof r.path !== 'string' ||
      typeof r.kind !== 'string' ||
      typeof r.mime_type !== 'string' ||
      typeof r.size_bytes !== 'number' ||
      !upload ||
      typeof upload.method !== 'string' ||
      typeof upload.url !== 'string' ||
      typeof upload.content_type !== 'string'
    ) {
      return null
    }
    tickets.push({
      file_id: r.file_id,
      path: r.path,
      kind: r.kind,
      mime_type: r.mime_type,
      size_bytes: r.size_bytes,
      upload: {
        method: upload.method,
        url: upload.url,
        token: typeof upload.token === 'string' ? upload.token : undefined,
        content_type: upload.content_type,
      },
    })
  }
  return tickets
}

export type FileUploadState = 'waiting' | 'uploading' | 'done' | 'failed'

export interface UploadFilesOptions {
  tickets: readonly UploadTicket[]
  blobs: readonly Blob[]
  /** Indexes already sent in an earlier attempt: they are not sent again. */
  skip?: ReadonlySet<number>
  /** Sends one file to its link (`uploadToSignedUrl`). */
  send: (ticket: UploadTicket, blob: Blob) => Promise<void>
  /** Told whenever a file changes state; `message` says why when it failed. */
  onState: (index: number, state: FileUploadState, message?: string) => void
  /** How many files go at once. Default 3. */
  concurrency?: number
}

/**
 * Sends every file that is not in `skip`, a few at a time. A file that fails does not stop the
 * others: the person sees which ones failed and presses the button again, which sends only those.
 */
export async function uploadFiles(options: UploadFilesOptions): Promise<{ done: number[]; failed: number[] }> {
  const { tickets, blobs, skip, send, onState } = options
  const pending: number[] = []
  tickets.forEach((_, index) => {
    if (!skip?.has(index)) pending.push(index)
  })
  const done: number[] = []
  const failed: number[] = []
  let next = 0

  const workers = Math.max(1, Math.min(options.concurrency ?? 3, pending.length))
  await Promise.all(
    Array.from({ length: workers }, async () => {
      for (;;) {
        const index = pending[next++]
        if (index === undefined) return
        onState(index, 'uploading')
        try {
          await send(tickets[index], blobs[index])
          done.push(index)
          onState(index, 'done')
        } catch (error) {
          failed.push(index)
          onState(index, 'failed', userMessage(error, 'This file could not be sent. Try again.'))
        }
      }
    }),
  )
  return { done: done.sort((a, b) => a - b), failed: failed.sort((a, b) => a - b) }
}

/**
 * The public status checks and the withdrawal answer `404` for "no such reference" AND for "wrong
 * access code", on purpose: the API does not say which. Keep it that way: the server's own sentence
 * (or one that names both), never "that reference does not exist".
 */
export function lookupFailure(error: unknown, what: 'submission' | 'application'): unknown {
  if (error instanceof ApiError && error.status === 404) {
    const message = error.serverMessage?.trim() || `We could not find a ${what} with that reference and access code. Check both and try again.`
    return new ApiError(message, error.code, 404, error.details, { serverMessage: error.serverMessage })
  }
  return error
}
