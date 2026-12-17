import { buildRegisterFiles, checkDocumentFiles } from '../forms/document.ts'
import { isApiError, userMessage } from '../http/errors.ts'
import type { UploadTicket } from '../http/files.ts'
import type { createIdempotencyKeeper } from '../http/idempotency.ts'
import type { CaseDocumentsApi } from './caseDocuments.ts'

/**
 * Adding documents to a case is three steps (see caseDocuments.ts): declare the files, PUT each one
 * to its own single-use link, register what arrived. This runs them for a list of files and reports
 * what happened to EACH file, so one bad file does not lose the others and a retry does not upload
 * the finished ones again. No React: the page's hook only keeps the list and renders it.
 *
 *   ready     chosen, not sent yet
 *   waiting   declared (step 1) or about to be
 *   uploading its PUT is running
 *   uploaded  it is in storage; waiting to be registered (step 3)
 *   done      registered: it is on the case now
 *   failed    step 1 or its PUT failed. It has no ticket any more: a retry asks for a NEW link,
 *             never reuses a single-use one
 *
 * One Idempotency-Key per step per attempt: a retry of the same request reuses its key (so a lost
 * answer never makes two of anything), a different request gets a new one, and a key is dropped
 * after the step succeeded.
 */

export type UploadStatus = 'ready' | 'waiting' | 'uploading' | 'uploaded' | 'done' | 'failed'

export interface UploadItem {
  /** Local only: tells the rows apart. */
  id: string
  file: Blob & { name: string }
  description: string
  status: UploadStatus
  /** Why it failed, in words (or why registering failed, while it stays `uploaded`). */
  error: string | null
  /** Step 1's answer for this file, kept until it is registered or fails. */
  ticket: UploadTicket | null
}

export type IdempotencyKeeper = ReturnType<typeof createIdempotencyKeeper>

export interface UploadDeps {
  caseId: string
  api: Pick<CaseDocumentsApi, 'declareUploads' | 'registerDocuments'>
  /** Step 2 for one file: `uploadToSignedUrl` from src/http (only Content-Type, no cookies, no token). */
  upload: (ticket: UploadTicket, file: Blob, signal?: AbortSignal) => Promise<void>
  declareKeys: IdempotencyKeeper
  registerKeys: IdempotencyKeeper
  signal?: AbortSignal
  /** Files uploaded at the same time. Default 3. */
  concurrency?: number
}

export interface UploadOutcome {
  /** How many files were registered by this run. */
  registered: number
  /** Why step 3 failed (the uploaded files stay `uploaded`: try again to register them). */
  registerError: string | null
  /** A problem with the list itself (too many files, a file that breaks a limit): nothing was sent. */
  listProblem: string | null
}

/**
 * Sends the files that need sending (`ready`, or `failed` and asked for again; `onlyIds` narrows it to
 * those) and then registers everything that is `uploaded`. `patch` is told every change, so a screen
 * can follow along; the items passed in are not modified.
 */
export async function runUploads(
  deps: UploadDeps,
  items: readonly UploadItem[],
  onlyIds: ReadonlySet<string> | null,
  patch: (id: string, change: Partial<UploadItem>) => void,
): Promise<UploadOutcome> {
  const outcome: UploadOutcome = { registered: 0, registerError: null, listProblem: null }
  const local = new Map(items.map((item) => [item.id, { ...item }]))
  const update = (id: string, change: Partial<UploadItem>) => {
    const item = local.get(id)
    if (item) Object.assign(item, change)
    patch(id, change)
  }

  const toSend = items.filter((item) => (!onlyIds || onlyIds.has(item.id)) && (item.status === 'ready' || item.status === 'failed'))

  if (toSend.length > 0) {
    // Step 1. The same limits the page already showed, checked again so nothing is sent that cannot pass.
    const check = checkDocumentFiles(toSend.map((item) => item.file))
    const problems = [...check.general, ...Object.values(check.byFile)]
    if (problems.length > 0) {
      outcome.listProblem = problems[0]
      return outcome
    }

    toSend.forEach((item) => update(item.id, { status: 'waiting', error: null, ticket: null }))

    let tickets: UploadTicket[]
    try {
      const session = await deps.api.declareUploads(deps.caseId, check.declared, deps.declareKeys.current(JSON.stringify(check.declared)), deps.signal)
      if (session.tickets.length !== toSend.length) throw new Error('The server prepared a different number of uploads than files chosen. Try again.')
      deps.declareKeys.done() // the next declaration is a new thing: new links, never the old single-use ones
      tickets = session.tickets
    } catch (error) {
      if (isApiError(error) && error.kind === 'idempotency_key_reused') deps.declareKeys.done()
      const message = userMessage(error, 'The files could not be prepared. Try again.')
      toSend.forEach((item) => update(item.id, { status: 'failed', error: message, ticket: null }))
      return outcome
    }

    // Step 2: each file to its own link, a few at a time; one failing does not stop the others.
    toSend.forEach((item, index) => update(item.id, { ticket: tickets[index] }))
    let next = 0
    const worker = async () => {
      for (;;) {
        const index = next++
        const item = toSend[index]
        if (!item) return
        update(item.id, { status: 'uploading' })
        try {
          await deps.upload(tickets[index], item.file, deps.signal)
          update(item.id, { status: 'uploaded', error: null })
        } catch (error) {
          update(item.id, { status: 'failed', error: userMessage(error, 'This file could not be uploaded.'), ticket: null })
        }
      }
    }
    await Promise.all(Array.from({ length: Math.min(Math.max(deps.concurrency ?? 3, 1), toSend.length) }, worker))
  }

  // Step 3: everything that is in storage and not registered yet, in ONE call (the server registers all or none).
  const toRegister = [...local.values()].filter((item) => item.status === 'uploaded' && item.ticket)
  if (toRegister.length === 0) return outcome

  const files = buildRegisterFiles(toRegister.map((item) => ({ ticket: item.ticket as UploadTicket, name: item.file.name, description: item.description })))
  try {
    await deps.api.registerDocuments(deps.caseId, files, deps.registerKeys.current(JSON.stringify(files)), deps.signal)
    deps.registerKeys.done()
    toRegister.forEach((item) => update(item.id, { status: 'done', error: null, ticket: null }))
    outcome.registered = toRegister.length
  } catch (error) {
    if (isApiError(error) && error.kind === 'idempotency_key_reused') deps.registerKeys.done()
    outcome.registerError = userMessage(error, 'The files were uploaded but could not be added to the case. Try again.')
    // They stay in storage and stay `uploaded`: "Try again" registers them without uploading anything.
    toRegister.forEach((item) => update(item.id, { error: outcome.registerError }))
  }
  return outcome
}
