import type { ApplicationBody } from '../forms/publicApplication.ts'
import { lookupBody, type LookupForm } from '../forms/publicLookup.ts'
import type { HttpClient } from '../http/client.ts'
import { uploadToSignedUrl, type DeclaredFile, type TransferOptions, type UploadTicket } from '../http/files.ts'
import { invalidResponse, lookupFailure, parseTickets } from './publicUploads.ts'
import { parsePublicStatus, parseReceipt, type PublicStatus, type SubmissionReceipt } from './publicSubmissions.ts'

/**
 * The public paralegal-application workflow (no login): what `/apply` and `/apply/status` ask of the
 * backend, and nothing else. No React; it takes the HTTP client as an argument, so the unit tests
 * drive it with a fake server.
 *
 *   POST /public/applications/uploads   declare the files (a CV is required), one upload link each
 *   PUT  <upload link>                  the raw file, straight to storage (no token, no cookies)
 *   POST /public/applications           send the application; answers the reference and access code ONCE
 *   POST /public/applications/status    check on it
 *   POST /public/applications/withdraw  withdraw it (cannot be undone: they would have to apply again)
 *
 * Every call here is public: no access token is sent and a TOKEN_EXPIRED answer is never "refreshed".
 */

export interface ApplicationUploads {
  /** Send it back, unchanged, as `application_id` when the application is submitted. */
  applicationId: string
  /** One per declared file, in the same order. */
  tickets: UploadTicket[]
}

export type ApplicationReceipt = SubmissionReceipt

export interface ApplicationStatus extends PublicStatus {
  /** `true` while the application has not been decided. `false` when the API did not say. */
  canWithdraw: boolean
}

export interface Withdrawn {
  reference: string
  status: string
}

const PUBLIC = { auth: false, refreshOnExpiry: false } as const

export function createPublicApplicationsApi(client: HttpClient, transfer: TransferOptions = {}) {
  return {
    /**
     * Step 1: every application starts here (a CV is required). `captchaToken` is the Turnstile token; it
     * is single-use. `idempotencyKey` is required: hold one per form (createIdempotencyKeeper).
     */
    async declareUploads(
      files: readonly DeclaredFile[],
      captchaToken: string | undefined,
      idempotencyKey: string,
      signal?: AbortSignal,
    ): Promise<ApplicationUploads> {
      const data = await client.post<{ application_id?: unknown; files?: unknown }>(
        '/public/applications/uploads',
        { ...(captchaToken ? { captcha_token: captchaToken } : {}), files },
        { ...PUBLIC, idempotencyKey, signal },
      )
      const tickets = parseTickets(data?.files)
      if (typeof data?.application_id !== 'string' || !tickets || tickets.length !== files.length) throw invalidResponse()
      return { applicationId: data.application_id, tickets }
    },

    /** Step 2: one file to its single-use link. Only `Content-Type` is sent, never the token or cookies. */
    sendFile: (ticket: UploadTicket, blob: Blob, signal?: AbortSignal) =>
      uploadToSignedUrl(ticket, blob, { ...transfer, signal: signal ?? transfer.signal }),

    /**
     * Step 3: send the application. `201` answers the reference and the access code, once. `409` means an
     * application for this email is already in progress (or this `application_id` was already used). Use
     * the SAME `idempotencyKey` for every retry of the same application.
     */
    async submit(
      body: ApplicationBody,
      captchaToken: string | undefined,
      idempotencyKey: string,
      signal?: AbortSignal,
    ): Promise<ApplicationReceipt> {
      const data = await client.post<unknown>(
        '/public/applications',
        { ...body, ...(captchaToken ? { captcha_token: captchaToken } : {}) },
        { ...PUBLIC, idempotencyKey, signal },
      )
      const receipt = parseReceipt(data)
      if (!receipt) throw invalidResponse()
      return receipt
    },

    /** A wrong reference and a wrong code are the same `404`: the message never says which one was wrong. */
    async checkStatus(form: LookupForm, signal?: AbortSignal): Promise<ApplicationStatus> {
      try {
        const data = await client.post<unknown>('/public/applications/status', lookupBody(form), {
          ...PUBLIC,
          idempotencyKey: false,
          signal,
        })
        const status = parsePublicStatus(data)
        if (!status) throw invalidResponse()
        return { ...status, canWithdraw: status.canWithdraw === true }
      } catch (error) {
        throw lookupFailure(error, 'application')
      }
    },

    /**
     * The applicant withdraws their own application. It cannot be undone. `409` once it has been decided
     * (or was already withdrawn); the status check and the withdrawal share one limit (20 per 15 minutes).
     */
    async withdraw(form: LookupForm, signal?: AbortSignal): Promise<Withdrawn> {
      try {
        const data = await client.post<{ reference?: unknown; status?: unknown }>(
          '/public/applications/withdraw',
          lookupBody(form),
          { ...PUBLIC, idempotencyKey: false, signal },
        )
        return {
          reference: typeof data?.reference === 'string' ? data.reference : form.reference.trim(),
          status: typeof data?.status === 'string' ? data.status : 'withdrawn',
        }
      } catch (error) {
        throw lookupFailure(error, 'application')
      }
    },
  }
}

export type PublicApplicationsApi = ReturnType<typeof createPublicApplicationsApi>
