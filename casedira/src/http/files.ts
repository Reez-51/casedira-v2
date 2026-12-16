/**
 * Files, the documented way. Pure (it is given its `fetch`), so the unit tests run it as is.
 *
 * UPLOADING is always three steps (OpenAPI: the three `.../uploads` operations):
 *   1. POST .../uploads    declare the files (name, kind, mime type, EXACT size). Nothing is stored.
 *                          You get one single-use upload link per file (valid 2 hours).
 *   2. PUT <upload.url>    the raw file, `Content-Type` exactly `upload.content_type`, NO other headers.
 *                          This goes to the storage service, not to the API: never send the access
 *                          token or cookies there (uploadToSignedUrl sends neither).
 *   3. POST ...            register the files with the API, sending back each `path` unchanged
 *                          (public submission / application / case documents).
 * DOWNLOADING is two steps: GET .../link returns `{ url, expires_in_seconds }` (a link good for
 * 5 minutes: ask again when it expires, NEVER store it), then the browser opens that URL.
 */
import { ApiError, describeFailure } from './errors.ts'
import type { FetchLike } from './client.ts'

const MB = 1024 * 1024

export type UploadProfile = 'submission' | 'application' | 'caseDocument'
export type FileKind = 'document' | 'image' | 'audio'
export type ApplicationFileKind = 'cv' | 'certificate' | 'other'

const DOCUMENT_MIMES = [
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'text/plain',
] as const
const SHEET_MIMES = ['application/vnd.ms-excel', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'] as const
const IMAGE_MIMES = ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif'] as const
const AUDIO_MIMES = ['audio/mpeg', 'audio/mp4', 'audio/x-m4a', 'audio/m4a', 'audio/webm', 'audio/wav', 'audio/x-wav', 'audio/ogg'] as const
const APPLICATION_MIMES = [
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/heic',
  'image/heif',
] as const

interface MediaRules {
  mimes: readonly string[]
  maxBytes: number
}
interface ProfileRules {
  maxFiles: number
  /** All the files together. */
  maxTotalBytes?: number
  /** Public submission and case documents: by kind. */
  kinds?: Record<FileKind, MediaRules>
  /** Applications: one rule for every file, and `cv` / `certificate` / `other` as the kind. */
  application?: MediaRules
}

/** The limits of the three upload endpoints, from the OpenAPI document. The server checks them again. */
export const UPLOAD_RULES: Record<UploadProfile, ProfileRules> = {
  // POST /public/submissions/uploads: at most 10 files and 50 MB in total; documents and images 10 MB each, voice notes 25 MB.
  submission: {
    maxFiles: 10,
    maxTotalBytes: 50 * MB,
    kinds: {
      document: { mimes: DOCUMENT_MIMES, maxBytes: 10 * MB },
      image: { mimes: IMAGE_MIMES, maxBytes: 10 * MB },
      audio: { mimes: AUDIO_MIMES, maxBytes: 25 * MB },
    },
  },
  // POST /public/applications/uploads: at most 5 files, 30 MB in total, 10 MB each; exactly one is the cv.
  application: { maxFiles: 5, maxTotalBytes: 30 * MB, application: { mimes: APPLICATION_MIMES, maxBytes: 10 * MB } },
  // POST /cases/{id}/documents/uploads: at most 10 files; documents and images 25 MB each, audio 50 MB.
  caseDocument: {
    maxFiles: 10,
    kinds: {
      document: { mimes: [...DOCUMENT_MIMES, ...SHEET_MIMES], maxBytes: 25 * MB },
      image: { mimes: IMAGE_MIMES, maxBytes: 25 * MB },
      audio: { mimes: AUDIO_MIMES, maxBytes: 50 * MB },
    },
  },
}

/** The longest voice note the API accepts, in seconds. */
export const MAX_AUDIO_SECONDS = 7200

/** The largest JSON request body the API accepts (it answers 413 above this). */
export const MAX_JSON_BODY_BYTES = 1024 * 1024

/* ---------------------------------- declaring files ---------------------------------- */

/** What a browser `File` has that we need. */
export interface FileLike {
  name: string
  type: string
  size: number
}

export interface DeclaredFile {
  name: string
  kind: string
  mime_type: string
  size_bytes: number
  duration_seconds?: number
}

export interface FileProblem {
  /** Position in the list that was checked. */
  index: number
  name: string
  reason: string
}

const EXTENSION_MIMES: Record<string, string> = {
  pdf: 'application/pdf',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  txt: 'text/plain',
  xls: 'application/vnd.ms-excel',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  heic: 'image/heic',
  heif: 'image/heif',
  mp3: 'audio/mpeg',
  m4a: 'audio/x-m4a',
  webm: 'audio/webm',
  wav: 'audio/wav',
  ogg: 'audio/ogg',
}

/**
 * The mime type to declare: the browser's, lower-cased and WITHOUT parameters (the API wants exactly
 * `audio/webm`, not `audio/webm;codecs=opus`). Some browsers leave `type` empty (HEIC, for one), so
 * the file extension is the fallback.
 */
export function normalizeMime(type: string, name = ''): string {
  const clean = type.split(';', 1)[0].trim().toLowerCase()
  if (clean) return clean
  const ext = name.includes('.') ? name.split('.').pop()!.toLowerCase() : ''
  return EXTENSION_MIMES[ext] ?? ''
}

const kindOfMime = (mime: string): FileKind | null =>
  mime.startsWith('image/') ? 'image' : mime.startsWith('audio/') ? 'audio' : mime ? 'document' : null

export const formatBytes = (bytes: number) =>
  bytes >= MB ? `${Math.round((bytes / MB) * 10) / 10} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`

export interface DeclareOptions {
  /** `application` only: which kind each file is (exactly one must be `cv`). */
  applicationKinds?: readonly ApplicationFileKind[]
  /** `submission` / `caseDocument`, voice notes: how long each file is. */
  durations?: readonly (number | undefined)[]
}

/**
 * Checks files against the documented limits and builds the body of the `.../uploads` request.
 * Returns the declared files that passed and a list of problems in plain language; send the files
 * only when `problems` is empty. (The server checks again; this saves a round trip and explains.)
 */
export function declareFiles(profile: UploadProfile, files: readonly FileLike[], options: DeclareOptions = {}) {
  const rules = UPLOAD_RULES[profile]
  const problems: FileProblem[] = []
  const declared: DeclaredFile[] = []

  if (files.length === 0) problems.push({ index: -1, name: '', reason: 'Choose at least one file.' })
  if (files.length > rules.maxFiles) {
    problems.push({ index: -1, name: '', reason: `Attach at most ${rules.maxFiles} files.` })
  }

  let total = 0
  files.forEach((file, index) => {
    const fail = (reason: string) => problems.push({ index, name: file.name, reason })
    const mime = normalizeMime(file.type, file.name)
    total += file.size

    if (file.size < 1) return fail('This file is empty.')
    if (file.name.length < 1 || file.name.length > 255) return fail('The file name must be 1 to 255 characters.')

    if (rules.application) {
      const kind = options.applicationKinds?.[index] ?? 'other'
      if (!rules.application.mimes.includes(mime)) return fail('Only PDF, Word and image (JPEG, PNG, WebP, HEIC) files are accepted.')
      if (file.size > rules.application.maxBytes) return fail(`This file is larger than ${formatBytes(rules.application.maxBytes)}.`)
      declared.push({ name: file.name, kind, mime_type: mime, size_bytes: file.size })
      return
    }

    const kind = kindOfMime(mime)
    const rule = kind && rules.kinds?.[kind]
    if (!kind || !rule || !rule.mimes.includes(mime)) return fail('This type of file is not accepted.')
    if (file.size > rule.maxBytes) return fail(`This file is larger than ${formatBytes(rule.maxBytes)}.`)
    const item: DeclaredFile = { name: file.name, kind, mime_type: mime, size_bytes: file.size }
    const seconds = options.durations?.[index]
    if (kind === 'audio' && seconds !== undefined) {
      if (!Number.isInteger(seconds) || seconds < 1 || seconds > MAX_AUDIO_SECONDS) return fail('A voice note can be 1 second to 2 hours long.')
      item.duration_seconds = seconds
    }
    declared.push(item)
  })

  if (rules.maxTotalBytes !== undefined && total > rules.maxTotalBytes) {
    problems.push({ index: -1, name: '', reason: `The files together are larger than ${formatBytes(rules.maxTotalBytes)}.` })
  }
  if (rules.application) {
    const cvs = (options.applicationKinds ?? []).slice(0, files.length).filter((k) => k === 'cv').length
    if (cvs !== 1) problems.push({ index: -1, name: '', reason: 'Mark exactly one file as your CV.' })
  }

  return { declared, problems }
}

/* ------------------------------------ uploading ------------------------------------- */

/** One entry of the `files` list the `.../uploads` endpoints answer with. */
export interface UploadTicket {
  file_id: string
  path: string
  kind: string
  mime_type: string
  size_bytes: number
  upload: { method: string; url: string; token?: string; content_type: string }
}

/** The signed upload URL must be https (the storage service); anything else is refused, not followed. */
export function isSafeUrl(value: string, allowHttp = false): boolean {
  try {
    const url = new URL(value)
    return url.protocol === 'https:' || (allowHttp && url.protocol === 'http:')
  } catch {
    return false
  }
}

export interface TransferOptions {
  fetch?: FetchLike
  signal?: AbortSignal
  /** For tests and local stubs only. */
  allowHttp?: boolean
}

const uploadFailure = (status: number, code: string, message?: string) =>
  new ApiError(describeFailure({ status, code, message }), code, status, undefined, { serverMessage: message })

/**
 * Step 2: PUT the raw file to its single-use link. Only `Content-Type` is sent (exactly as the
 * ticket says), with no cookies and no `Authorization`: this is the storage service, not our API.
 */
export async function uploadToSignedUrl(ticket: UploadTicket, body: Blob, options: TransferOptions = {}): Promise<void> {
  const { upload } = ticket
  if (upload.method !== 'PUT') throw uploadFailure(0, 'UPLOAD_FAILED', `Unexpected upload method ${upload.method}.`)
  if (!isSafeUrl(upload.url, options.allowHttp)) throw uploadFailure(0, 'UPLOAD_FAILED', 'The upload address is not a secure link.')
  if (body.size !== ticket.size_bytes) {
    throw uploadFailure(0, 'UPLOAD_MISMATCH', 'The file changed after it was checked. Choose it again.')
  }

  const send = options.fetch ?? ((input, init) => globalThis.fetch(input, init))
  let response: Response
  try {
    response = await send(upload.url, {
      method: 'PUT',
      headers: { 'Content-Type': upload.content_type },
      body,
      credentials: 'omit',
      cache: 'no-store',
      signal: options.signal,
    })
  } catch {
    throw options.signal?.aborted ? uploadFailure(0, 'ABORTED') : uploadFailure(0, 'NETWORK_ERROR')
  }

  if (!response.ok) {
    const text = await response.text().catch(() => '')
    let message: string | undefined
    try {
      const parsed = JSON.parse(text) as { message?: unknown; error?: unknown }
      message = typeof parsed.message === 'string' ? parsed.message : typeof parsed.error === 'string' ? parsed.error : undefined
    } catch {
      /* not JSON: fall through to the generic message */
    }
    throw uploadFailure(response.status, 'UPLOAD_FAILED', message ? `A file was refused by the storage service: ${message}` : undefined)
  }
}

/**
 * Step 2 for every file of an upload session. `blobs[i]` goes to `tickets[i]` (the API answers in
 * the order the files were declared); the size and type are checked against the ticket first.
 * Uploads run a few at a time; the first failure stops the rest and is thrown.
 */
export async function uploadAll(tickets: readonly UploadTicket[], blobs: readonly Blob[], options: TransferOptions & { concurrency?: number } = {}) {
  if (tickets.length !== blobs.length) {
    throw uploadFailure(0, 'UPLOAD_MISMATCH', 'The server prepared a different number of uploads than files chosen.')
  }
  const pending = tickets.map((ticket, index) => ({ ticket, blob: blobs[index] }))
  const workers = Math.max(1, Math.min(options.concurrency ?? 3, pending.length))
  let next = 0
  let failed: unknown

  await Promise.all(
    Array.from({ length: workers }, async () => {
      while (failed === undefined) {
        const item = pending[next++]
        if (!item) return
        try {
          await uploadToSignedUrl(item.ticket, item.blob, options)
        } catch (error) {
          failed ??= error
        }
      }
    }),
  )
  if (failed !== undefined) throw failed
}
