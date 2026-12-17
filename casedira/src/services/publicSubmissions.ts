import type { SubmissionBody } from '../forms/publicSubmission.ts'
import { lookupBody, type LookupForm } from '../forms/publicLookup.ts'
import type { HttpClient } from '../http/client.ts'
import { uploadToSignedUrl, type DeclaredFile, type TransferOptions, type UploadTicket } from '../http/files.ts'
import { invalidResponse, lookupFailure, parseTickets } from './publicUploads.ts'

/**
 * The public case-submission workflow (no login): what the `/submit` and `/submit/status` screens
 * ask of the backend, and nothing else. No React; it takes the HTTP client as an argument, so the
 * unit tests drive it with a fake server.
 *
 *   POST /public/submissions/uploads   declare the files, get one upload link each   (CAPTCHA, Idempotency-Key)
 *   PUT  <upload link>                 the raw file, straight to storage              (no token, no cookies)
 *   POST /public/submissions           send the case; answers the reference and the access code ONCE
 *   POST /public/submissions/status    check on it with the reference and the access code
 *
 * Every call here is public: no access token is sent and a TOKEN_EXPIRED answer is never "refreshed".
 */

export interface SubmissionUploads {
  /** Send it back, unchanged, as `submission_id` when the case is submitted. */
  submissionId: string
  /** One per declared file, in the same order. */
  tickets: UploadTicket[]
}

export interface SubmissionReceipt {
  reference: string
  /** Shown ONCE: the server keeps only a hash, so it cannot be shown again. Never store it. */
  accessCode: string
  /** A sentence from the server for the person. */
  notice: string
}

export interface PublicStatus {
  reference: string
  /** The server's word for it (`received`, `under_review`, `accepted`, `declined`...); shown with `titleCase`. */
  status: string
  submittedAt: string | null
  updatedAt: string | null
  /** An optional note written by staff for the person. */
  message: string | null
}

/** Shared by the submission and application status answers. */
export function parsePublicStatus(raw: unknown): (PublicStatus & { canWithdraw: boolean | null }) | null {
  if (!raw || typeof raw !== 'object') return null
  const r = raw as Record<string, unknown>
  if (typeof r.reference !== 'string' || typeof r.status !== 'string') return null
  return {
    reference: r.reference,
    status: r.status,
    submittedAt: typeof r.submitted_at === 'string' ? r.submitted_at : null,
    updatedAt: typeof r.updated_at === 'string' ? r.updated_at : null,
    message: typeof r.message === 'string' && r.message.trim() ? r.message : null,
    canWithdraw: typeof r.can_withdraw === 'boolean' ? r.can_withdraw : null,
  }
}

/** The answer to a successful submit (`reference`, `access_code`, `notice`), shared by both forms. */
export function parseReceipt(raw: unknown): SubmissionReceipt | null {
  if (!raw || typeof raw !== 'object') return null
  const r = raw as Record<string, unknown>
  if (typeof r.reference !== 'string' || typeof r.access_code !== 'string' || !r.reference || !r.access_code) return null
  return { reference: r.reference, accessCode: r.access_code, notice: typeof r.notice === 'string' ? r.notice : '' }
}

const PUBLIC = { auth: false, refreshOnExpiry: false } as const

export function createPublicSubmissionsApi(client: HttpClient, transfer: TransferOptions = {}) {
  return {
    /**
     * Step 1 (only with files). `captchaToken` is the Turnstile token ("required in production"); it is
     * single-use. `idempotencyKey` is required: hold one per form (createIdempotencyKeeper).
     */
    async declareUploads(
      files: readonly DeclaredFile[],
      captchaToken: string | undefined,
      idempotencyKey: string,
      signal?: AbortSignal,
    ): Promise<SubmissionUploads> {
      const data = await client.post<{ submission_id?: unknown; files?: unknown }>(
        '/public/submissions/uploads',
        { ...(captchaToken ? { captcha_token: captchaToken } : {}), files },
        { ...PUBLIC, idempotencyKey, signal },
      )
      const tickets = parseTickets(data?.files)
      if (typeof data?.submission_id !== 'string' || !tickets || tickets.length !== files.length) throw invalidResponse()
      return { submissionId: data.submission_id, tickets }
    },

    /** Step 2: one file to its single-use link. Only `Content-Type` is sent, never the token or cookies. */
    sendFile: (ticket: UploadTicket, blob: Blob, signal?: AbortSignal) =>
      uploadToSignedUrl(ticket, blob, { ...transfer, signal: signal ?? transfer.signal }),

    /**
     * Step 3: send the case. `201` answers the reference and the access code, once. `body` already holds
     * `submission_id` and the files' `path`s when there are files. Use the SAME `idempotencyKey` for every
     * retry of the same case: a lost answer is then replayed, not submitted twice.
     */
    async submit(
      body: SubmissionBody,
      captchaToken: string | undefined,
      idempotencyKey: string,
      signal?: AbortSignal,
    ): Promise<SubmissionReceipt> {
      const data = await client.post<unknown>(
        '/public/submissions',
        { ...body, ...(captchaToken ? { captcha_token: captchaToken } : {}) },
        { ...PUBLIC, idempotencyKey, signal },
      )
      const receipt = parseReceipt(data)
      if (!receipt) throw invalidResponse()
      return receipt
    },

    /** A wrong reference and a wrong code are the same `404`: the message never says which one was wrong. */
    async checkStatus(form: LookupForm, signal?: AbortSignal): Promise<PublicStatus> {
      try {
        const data = await client.post<unknown>('/public/submissions/status', lookupBody(form), {
          ...PUBLIC,
          idempotencyKey: false,
          signal,
        })
        const status = parsePublicStatus(data)
        if (!status) throw invalidResponse()
        return status
      } catch (error) {
        throw lookupFailure(error, 'submission')
      }
    },
  }
}

export type PublicSubmissionsApi = ReturnType<typeof createPublicSubmissionsApi>
