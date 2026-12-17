import { useEffect, useMemo, useRef, useState } from 'react'
import { checkDocumentFiles } from '../../../forms/document'
import { createIdempotencyKeeper, uploadToSignedUrl } from '../../../http'
import { caseDocumentsApi } from '../../../services/caseDocumentsApi'
import { runUploads, type UploadItem } from '../../../services/documentUpload'

let nextLocalId = 0

/**
 * The list of files being added to a case, and what has happened to each (see services/documentUpload.ts
 * for the three steps and the states). This hook only keeps the list and makes sure ONE run goes at a time.
 */
export function useDocumentUpload({ caseId, onRegistered }: { caseId: string; onRegistered: (count: number) => void }) {
  const [items, setItems] = useState<UploadItem[]>([])
  const [busy, setBusy] = useState(false)
  const [registerError, setRegisterError] = useState('')
  const [listProblem, setListProblem] = useState('')
  // One key per step per attempt (see createIdempotencyKeeper): a retry reuses it, a new thing gets a new one.
  const [declareKeys] = useState(() => createIdempotencyKeeper())
  const [registerKeys] = useState(() => createIdempotencyKeeper())
  // State only updates on the next render, so a fast double click needs a flag that is immediate.
  const running = useRef(false)
  const controller = useRef<AbortController | null>(null)

  // Leaving the page stops what is still in flight.
  useEffect(() => () => controller.current?.abort(), [])

  const toSend = useMemo(() => items.filter((item) => item.status === 'ready' || item.status === 'failed'), [items])
  // The documented limits, per file, BEFORE anything is sent.
  const check = useMemo(() => (toSend.length > 0 ? checkDocumentFiles(toSend.map((item) => item.file)) : null), [toSend])
  const problemByItem = useMemo(() => {
    const byId: Record<string, string> = {}
    toSend.forEach((item, index) => {
      const problem = check?.byFile[index]
      if (problem) byId[item.id] = problem
    })
    return byId
  }, [toSend, check])
  const generalProblems = check?.general ?? []
  const hasProblems = generalProblems.length > 0 || Object.keys(problemByItem).length > 0
  const waitingToRegister = items.some((item) => item.status === 'uploaded')
  // Everything still to send already failed once: the button says "Try again".
  const retrying = toSend.length > 0 && toSend.every((item) => item.status === 'failed')

  function addFiles(files: readonly File[]) {
    if (files.length === 0) return
    setListProblem('')
    setItems((prev) => [
      ...prev,
      ...files.map((file): UploadItem => ({ id: `file-${++nextLocalId}`, file, description: '', status: 'ready', error: null, ticket: null })),
    ])
  }

  const removeItem = (id: string) => setItems((prev) => prev.filter((item) => item.id !== id || !(item.status === 'ready' || item.status === 'failed')))
  const setDescription = (id: string, description: string) =>
    setItems((prev) => prev.map((item) => (item.id === id ? { ...item, description } : item)))

  /** Send what needs sending (all of it, or just `onlyId`) and register everything that arrived. */
  async function run(onlyId?: string) {
    if (running.current) return
    running.current = true
    setBusy(true)
    setListProblem('')
    setRegisterError('')
    const abort = new AbortController()
    controller.current = abort
    try {
      const outcome = await runUploads(
        {
          caseId,
          api: caseDocumentsApi,
          upload: (ticket, blob, signal) => uploadToSignedUrl(ticket, blob, { signal }),
          declareKeys,
          registerKeys,
          signal: abort.signal,
        },
        items,
        onlyId ? new Set([onlyId]) : null,
        (id, change) => setItems((prev) => prev.map((item) => (item.id === id ? { ...item, ...change } : item))),
      )
      if (outcome.listProblem) setListProblem(outcome.listProblem)
      if (outcome.registerError) setRegisterError(outcome.registerError)
      if (outcome.registered > 0) {
        // They are on the case now: the list of documents shows them, so they leave this one.
        setItems((prev) => prev.filter((item) => item.status !== 'done'))
        onRegistered(outcome.registered)
      }
    } finally {
      running.current = false
      setBusy(false)
    }
  }

  return {
    items,
    busy,
    registerError,
    listProblem,
    problemByItem,
    generalProblems,
    hasProblems,
    toSendCount: toSend.length,
    retrying,
    waitingToRegister,
    addFiles,
    removeItem,
    setDescription,
    run,
  }
}
