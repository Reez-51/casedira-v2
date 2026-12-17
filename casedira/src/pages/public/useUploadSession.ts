import { useRef, useState } from 'react'
import { createIdempotencyKeeper, type DeclaredFile, type UploadTicket } from '../../http'
import { uploadFiles, type FileUploadState } from '../../services/publicUploads'
import type { HumanCheckControl } from './useHumanCheck'

/** What step 1 gave back: the id to send with the form, and one upload link per file. */
export interface UploadSession {
  ownerId: string
  tickets: UploadTicket[]
}

export interface FileProgress {
  state: FileUploadState
  message?: string
}

/** Some files did not go through. The per-file reasons are on screen; nothing has been submitted. */
export class UploadsIncompleteError extends Error {
  constructor(failed: number, total: number) {
    super(
      failed === total
        ? 'Your files could not be sent. Nothing has been submitted yet. Check your connection and press the button again.'
        : `${failed} of ${total} files could not be sent. Nothing has been submitted yet. Press the button again to send only the ones marked below.`,
    )
    this.name = 'UploadsIncompleteError'
  }
}

/**
 * The file half of a public form: step 1 (get upload links, with a CAPTCHA token and an
 * Idempotency-Key), step 2 (send each file, tracking each one). It remembers what already went
 * through, so pressing the button again after a failure sends only what is missing and does not ask
 * for new links. Changing the list of files (`reset`) starts over.
 *
 * Ask for the links only when the declared files are new: the same files get the same key, so even a
 * lost answer is replayed rather than creating a second upload session.
 */
export function useUploadSession(api: {
  declare: (
    files: readonly DeclaredFile[],
    captchaToken: string | undefined,
    idempotencyKey: string,
  ) => Promise<UploadSession>
  send: (ticket: UploadTicket, blob: Blob) => Promise<void>
}) {
  const [keys] = useState(() => createIdempotencyKeeper())
  const [progress, setProgress] = useState<FileProgress[]>([])
  const session = useRef<{ fingerprint: string; value: UploadSession; sent: Set<number> } | null>(null)

  /** Declare (once per list of files) and send what is not sent yet. Resolves with the links when every file is in. */
  async function run(declared: readonly DeclaredFile[], blobs: readonly Blob[], human: HumanCheckControl): Promise<UploadSession> {
    const fingerprint = JSON.stringify(declared)
    if (session.current?.fingerprint !== fingerprint) {
      const captcha = await human.take()
      const value = await api.declare(declared, captcha, keys.current(fingerprint))
      session.current = { fingerprint, value, sent: new Set() }
      setProgress(declared.map(() => ({ state: 'waiting' })))
    }

    const current = session.current
    const { failed } = await uploadFiles({
      tickets: current.value.tickets,
      blobs,
      skip: current.sent,
      send: api.send,
      onState: (index, state, message) => {
        if (state === 'done') current.sent.add(index)
        setProgress((previous) => previous.map((item, i) => (i === index ? { state, message } : item)))
      },
    })
    if (failed.length > 0) throw new UploadsIncompleteError(failed.length, current.value.tickets.length)
    return current.value
  }

  return {
    progress,
    run,
    /** The list of files changed: the links belong to the old list. */
    reset() {
      session.current = null
      setProgress([])
    },
    /** The form was accepted: the next one is a new thing. */
    finish() {
      keys.done()
      session.current = null
      setProgress([])
    },
  }
}
