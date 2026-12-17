import { DOCUMENT_KINDS, type DocumentKind, type RegisterFile } from '../forms/document.ts'
import type { HttpClient } from '../http/client.ts'
import { getFileLink, type FileLink } from '../http/download.ts'
import type { DeclaredFile, UploadTicket } from '../http/files.ts'
import { enc, invalidResponse, isRec, readInt, readOneOf, readPerson, readString, type PersonRef } from './caseReaders.ts'

/**
 * The documents of a case. No React; it takes the HTTP client, so the unit tests drive it with a fake server.
 *
 *   GET  /cases/{id}/documents                 anyone who may see the case; `include_removed=true` is for supervisors only
 *   POST /cases/{id}/documents/uploads         step 1: declare the files, get one single-use upload link each (idempotent)
 *   (PUT <upload.url>                          step 2: the raw file to the storage service: see uploadToSignedUrl in src/http)
 *   POST /cases/{id}/documents                 step 3: register the uploaded files, `path` unchanged (idempotent)
 *   GET  /cases/{id}/documents/{docId}/link    a 5-minute download link (never keep it)
 *   POST /cases/{id}/documents/{docId}/remove  HIDE it, with a reason; nothing is destroyed, there is no restore
 *
 * Steps 1 and 3 are "allowed for only a paralegal assigned to the case, or a supervisor with
 * edit_cases AND view_all_cases"; hiding needs the supervisor's two permissions; the list and the
 * link are for anyone who may see the case.
 */

export interface DocumentRemoval {
  at: string
  by: PersonRef | null
  reason: string
}

export type ExtractionStatus = 'none' | 'pending' | 'done' | 'failed'

export interface CaseDocument {
  id: string
  kind: DocumentKind
  /** `upload`: staff added it. `submission`: the person who asked for help attached it. */
  source: 'upload' | 'submission'
  originalName: string
  mimeType: string
  sizeBytes: number
  /** Voice notes and recordings only. */
  durationSeconds: number | null
  description: string | null
  /** `null` for a file the submitter attached. */
  uploadedBy: PersonRef | null
  createdAt: string
  /** `null` while the document is in view. Only supervisors who may curate documents ever see a hidden one. */
  removed: DocumentRemoval | null
  /** What the reader (text extraction, transcripts) did with the file; the text itself is not served. */
  extraction: ExtractionStatus
}

export function parseDocument(raw: unknown): CaseDocument | null {
  if (!isRec(raw) || typeof raw.id !== 'string' || typeof raw.original_name !== 'string') return null

  let removed: DocumentRemoval | null = null
  if (isRec(raw.removed)) {
    removed = {
      at: readString(raw.removed.at) ?? '',
      by: readPerson(raw.removed.by),
      reason: readString(raw.removed.reason) ?? '',
    }
  }
  const extraction = isRec(raw.extraction) ? readOneOf<ExtractionStatus>(raw.extraction.status, ['none', 'pending', 'done', 'failed']) : null

  return {
    id: raw.id,
    kind: readOneOf<DocumentKind>(raw.kind, DOCUMENT_KINDS) ?? 'document',
    source: raw.source === 'submission' ? 'submission' : 'upload',
    originalName: raw.original_name,
    mimeType: readString(raw.mime_type) ?? '',
    sizeBytes: readInt(raw.size_bytes, 0),
    durationSeconds: typeof raw.duration_seconds === 'number' ? readInt(raw.duration_seconds, 0) || null : null,
    description: readString(raw.description),
    uploadedBy: readPerson(raw.uploaded_by),
    createdAt: readString(raw.created_at) ?? '',
    removed,
    extraction: extraction ?? 'none',
  }
}

const parseDocuments = (data: unknown): CaseDocument[] => {
  const documents = isRec(data) && Array.isArray(data.documents) ? data.documents : null
  if (!documents) throw invalidResponse()
  return documents.flatMap((raw) => parseDocument(raw) ?? [])
}

/** One entry of the `files` list step 1 answers with. A ticket we cannot use is an invalid answer. */
function parseTicket(raw: unknown): UploadTicket | null {
  if (!isRec(raw) || !isRec(raw.upload)) return null
  const { upload } = raw
  if (
    typeof raw.file_id !== 'string' ||
    typeof raw.path !== 'string' ||
    typeof raw.kind !== 'string' ||
    typeof raw.mime_type !== 'string' ||
    typeof raw.size_bytes !== 'number' ||
    typeof upload.method !== 'string' ||
    typeof upload.url !== 'string' ||
    typeof upload.content_type !== 'string'
  ) {
    return null
  }
  return {
    file_id: raw.file_id,
    path: raw.path,
    kind: raw.kind,
    mime_type: raw.mime_type,
    size_bytes: raw.size_bytes,
    upload: { method: upload.method, url: upload.url, token: readString(upload.token) ?? undefined, content_type: upload.content_type },
  }
}

export interface UploadSession {
  /** One per declared file, in the order they were declared. */
  tickets: UploadTicket[]
  /** The links stop working after this many seconds (2 hours). */
  expiresInSeconds: number
}

export function createCaseDocumentsApi(client: HttpClient) {
  const base = (caseId: string) => `/cases/${enc(caseId)}/documents`

  return {
    /** Oldest first, as the server sends them. `includeRemoved` is only honoured for supervisors who may curate documents. */
    async list(caseId: string, options: { includeRemoved?: boolean } = {}, signal?: AbortSignal): Promise<CaseDocument[]> {
      const data = await client.get(base(caseId), { query: options.includeRemoved ? { include_removed: true } : undefined, signal })
      return parseDocuments(data)
    },

    /** Step 1. Nothing is stored yet. `idempotencyKey`: one per attempt (createIdempotencyKeeper). */
    async declareUploads(caseId: string, files: readonly DeclaredFile[], idempotencyKey: string, signal?: AbortSignal): Promise<UploadSession> {
      const data = await client.post(`${base(caseId)}/uploads`, { files }, { idempotencyKey, signal })
      const raw = isRec(data) && Array.isArray(data.files) ? data.files : null
      if (!raw) throw invalidResponse()
      const tickets = raw.map(parseTicket)
      if (tickets.some((ticket) => ticket === null)) throw invalidResponse()
      return { tickets: tickets as UploadTicket[], expiresInSeconds: isRec(data) ? readInt(data.expires_in_seconds, 7200, 1) : 7200 }
    },

    /**
     * Step 3: the database checks that every file really is in storage with the declared size and type
     * and refuses ALL of them (400) if one is missing. A file can be registered once (409 the second time).
     */
    async registerDocuments(caseId: string, files: readonly RegisterFile[], idempotencyKey: string, signal?: AbortSignal): Promise<CaseDocument[]> {
      return parseDocuments(await client.post(base(caseId), { files }, { idempotencyKey, signal }))
    },

    /** A link good for about 5 minutes. Open it on click and drop it: never store it. */
    async getLink(caseId: string, documentId: string, signal?: AbortSignal): Promise<{ url: string; expiresInSeconds: number }> {
      const link = await getFileLink<FileLink>(client, `${base(caseId)}/${enc(documentId)}/link`, signal)
      return { url: link.url, expiresInSeconds: readInt(link.expires_in_seconds, 300, 1) }
    },

    /** Hides the document (`409` if it is already hidden). Returns it as the server now has it. */
    async remove(caseId: string, documentId: string, reason: string, signal?: AbortSignal): Promise<CaseDocument> {
      const data = await client.post<{ document?: unknown }>(`${base(caseId)}/${enc(documentId)}/remove`, { reason }, { signal })
      const document = isRec(data) ? parseDocument(data.document) : null
      if (!document) throw invalidResponse()
      return document
    },
  }
}

export type CaseDocumentsApi = ReturnType<typeof createCaseDocumentsApi>
