import { UPLOAD_RULES, declareFiles, type DeclaredFile, type FileLike, type UploadTicket } from '../http/files.ts'
import type { Checked, FieldErrors } from './caseFormErrors.ts'

/*
 * Case documents (`POST /cases/{id}/documents/uploads`, `POST /cases/{id}/documents`, and
 * `POST /cases/{id}/documents/{docId}/remove`). The limits are the OpenAPI document's; the server
 * checks them again. Pure, so it is unit-tested.
 */

export const DOCUMENT_LIMITS = {
  /** "at most 10 files per request" (the upload and the register call). */
  maxFiles: UPLOAD_RULES.caseDocument.maxFiles,
  descriptionMax: 1000,
  removeReasonMin: 2,
  removeReasonMax: 1000,
} as const

export const DOCUMENT_KINDS = ['document', 'image', 'audio'] as const
export type DocumentKind = (typeof DOCUMENT_KINDS)[number]

export const DOCUMENT_KIND_LABELS: Record<DocumentKind, string> = {
  document: 'Document',
  image: 'Image',
  audio: 'Audio',
}

/** The `accept` of the file input: every documented type, plus the extensions for browsers that give no type (HEIC). */
export const DOCUMENT_ACCEPT = [
  ...new Set(Object.values(UPLOAD_RULES.caseDocument.kinds ?? {}).flatMap((rule) => rule.mimes)),
  '.pdf',
  '.doc',
  '.docx',
  '.xls',
  '.xlsx',
  '.txt',
  '.heic',
  '.heif',
  '.m4a',
].join(',')

export interface FileCheck {
  /** The body of step 1, one entry per file, in the same order. Meaningful only when there are no problems. */
  declared: DeclaredFile[]
  /** Problems with ONE file, by its position in the list that was checked. */
  byFile: Record<number, string>
  /** Problems with the list (none chosen, too many). */
  general: string[]
}

/** The documented limits, checked before anything is sent: count, size and type, with a sentence per file. */
export function checkDocumentFiles(files: readonly FileLike[]): FileCheck {
  const { declared, problems } = declareFiles('caseDocument', files)
  const byFile: Record<number, string> = {}
  const general: string[] = []
  for (const problem of problems) {
    if (problem.index >= 0) byFile[problem.index] = problem.reason
    else general.push(problem.reason)
  }
  return { declared, byFile, general }
}

/** One file of the register call (step 3): the `path` is EXACTLY what step 1 returned. */
export interface RegisterFile {
  path: string
  kind: string
  original_name: string
  mime_type: string
  size_bytes: number
  description?: string
}

export function buildRegisterFiles(
  items: readonly { ticket: UploadTicket; name: string; description: string }[],
): RegisterFile[] {
  return items.map(({ ticket, name, description }) => {
    const file: RegisterFile = {
      path: ticket.path,
      kind: ticket.kind,
      original_name: name,
      mime_type: ticket.mime_type,
      size_bytes: ticket.size_bytes,
    }
    const text = description.trim()
    if (text) file.description = text.slice(0, DOCUMENT_LIMITS.descriptionMax)
    return file
  })
}

export function checkDescription(text: string): string | undefined {
  return text.trim().length > DOCUMENT_LIMITS.descriptionMax ? `Use at most ${DOCUMENT_LIMITS.descriptionMax} characters.` : undefined
}

/** Hiding a document needs a reason (2 to 1000 characters): it is kept with the record and in the case history. */
export function validateRemoveReason(text: string): Checked<{ reason: string }> {
  const reason = text.trim()
  const errors: FieldErrors = {}
  if (reason.length < DOCUMENT_LIMITS.removeReasonMin) errors.reason = `Say why it is being removed (at least ${DOCUMENT_LIMITS.removeReasonMin} characters).`
  else if (reason.length > DOCUMENT_LIMITS.removeReasonMax) errors.reason = `Use at most ${DOCUMENT_LIMITS.removeReasonMax} characters.`
  return Object.keys(errors).length > 0 ? { errors, body: null } : { errors, body: { reason } }
}

/** A voice note's length: `75` -> "1:15", `3725` -> "1:02:05". */
export function formatDuration(seconds: number | null | undefined): string {
  if (typeof seconds !== 'number' || !Number.isFinite(seconds) || seconds < 0) return ''
  const total = Math.round(seconds)
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const s = total % 60
  const two = (n: number) => String(n).padStart(2, '0')
  return h > 0 ? `${h}:${two(m)}:${two(s)}` : `${m}:${two(s)}`
}
