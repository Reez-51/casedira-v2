// Run with: npm test
// The case-documents service (list, the 3-step upload, link, hide), the per-file upload runner and the
// document form rules, against a scripted fake server (no network). Each assertion is something the
// OpenAPI document says about /cases/{id}/documents...
import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  DOCUMENT_ACCEPT,
  DOCUMENT_LIMITS,
  buildRegisterFiles,
  checkDocumentFiles,
  formatDuration,
  validateRemoveReason,
} from '../src/forms/document.ts'
import { createHttpClient } from '../src/http/client.ts'
import { ApiError } from '../src/http/errors.ts'
import { uploadToSignedUrl, type UploadTicket } from '../src/http/files.ts'
import { createIdempotencyKeeper } from '../src/http/idempotency.ts'
import { createCaseDocumentsApi, parseDocument } from '../src/services/caseDocuments.ts'
import { runUploads, type UploadItem } from '../src/services/documentUpload.ts'

interface Reply {
  status?: number
  json?: unknown
  network?: boolean
}
interface Call {
  url: string
  method: string
  headers: Record<string, string>
  body: string | undefined
}

const ok = (data: unknown, status = 200): Reply => ({ status, json: { success: true, data } })
const fail = (status: number, code: string, message = 'm', details?: unknown): Reply => ({
  status,
  json: { success: false, error: { code, message, ...(details ? { details } : {}) }, timestamp: 'now' },
})

function setup(script: Reply[], fallback: Reply = ok({})) {
  const calls: Call[] = []
  const fetch = async (url: string, init: RequestInit = {}) => {
    calls.push({ url, method: init.method ?? 'GET', headers: { ...(init.headers as Record<string, string>) }, body: init.body as string | undefined })
    const reply = script.shift() ?? fallback
    if (reply.network) throw new TypeError('fetch failed')
    return new Response(reply.json === undefined ? null : JSON.stringify(reply.json), { status: reply.status ?? 200 })
  }
  const http = createHttpClient({ baseUrl: 'https://api.example.test/api/v1', fetch, sleep: async () => {} })
  http.setToken('staff-access-token')
  return { api: createCaseDocumentsApi(http), calls }
}

const header = (call: Call, name: string) => Object.entries(call.headers).find(([k]) => k.toLowerCase() === name.toLowerCase())?.[1]

const CASE_ID = '4c7e0a1b-2d3f-4a5b-8c6d-7e8f9a0b1c2d'
const DOC_ID = '5d8f1b2c-3e4a-4b6c-9d7e-8f9a0b1c2d3e'
const KEY = '7d9e2f3a-1b4c-4d5e-8f6a-9b0c1d2e3f4a'
const BASE = `https://api.example.test/api/v1/cases/${CASE_ID}/documents`

const RAW_DOC = {
  id: DOC_ID,
  kind: 'document',
  source: 'upload',
  original_name: 'lease.pdf',
  mime_type: 'application/pdf',
  size_bytes: 482113,
  duration_seconds: null,
  description: 'The signed lease',
  uploaded_by: { id: '7a1c2d3e-4f5a-4b6c-8d7e-9f0a1b2c3d4e', full_name: 'Obi Paralegal' },
  created_at: '2026-12-12T10:15:30.000Z',
  removed: null,
  extraction: { status: 'done', method: 'pdf-text', at: '2026-12-12T10:16:00.000Z' },
}

describe('list  (GET /cases/{id}/documents)', () => {
  it('reads every documented field', async () => {
    const { api, calls } = setup([ok({ documents: [RAW_DOC] })])
    const [doc] = await api.list(CASE_ID)

    assert.equal(calls[0].url, BASE, 'no include_removed unless asked')
    assert.equal(calls[0].method, 'GET')
    assert.deepEqual(doc, {
      id: DOC_ID,
      kind: 'document',
      source: 'upload',
      originalName: 'lease.pdf',
      mimeType: 'application/pdf',
      sizeBytes: 482113,
      durationSeconds: null,
      description: 'The signed lease',
      uploadedBy: { id: '7a1c2d3e-4f5a-4b6c-8d7e-9f0a1b2c3d4e', fullName: 'Obi Paralegal' },
      createdAt: '2026-12-12T10:15:30.000Z',
      removed: null,
      extraction: 'done',
    })
  })

  it('include_removed=true is sent only when asked for', async () => {
    const { api, calls } = setup([ok({ documents: [] }), ok({ documents: [] })])
    await api.list(CASE_ID, { includeRemoved: true })
    await api.list(CASE_ID, { includeRemoved: false })
    assert.equal(calls[0].url, `${BASE}?include_removed=true`)
    assert.equal(calls[1].url, BASE)
  })

  it('a hidden document says who hid it, when and why; a submitter\'s file has no uploader', () => {
    const doc = parseDocument({
      ...RAW_DOC,
      source: 'submission',
      uploaded_by: null,
      removed: { at: '2026-12-14T09:00:00.000Z', by: { id: 'u1', full_name: null }, reason: 'Uploaded to the wrong case' },
    })
    assert.equal(doc?.source, 'submission')
    assert.equal(doc?.uploadedBy, null)
    assert.deepEqual(doc?.removed, { at: '2026-12-14T09:00:00.000Z', by: { id: 'u1', fullName: null }, reason: 'Uploaded to the wrong case' })
  })

  it('a voice note keeps its length; an unknown kind or extraction state does not break the row', () => {
    const doc = parseDocument({ ...RAW_DOC, kind: 'audio', duration_seconds: 75, extraction: { status: 'weird' } })
    assert.equal(doc?.durationSeconds, 75)
    assert.equal(doc?.extraction, 'none')
    assert.equal(parseDocument({ ...RAW_DOC, kind: '???' })?.kind, 'document')
    assert.equal(parseDocument({ ...RAW_DOC, id: undefined }), null)
  })

  it('an answer that is not the documented shape is an INVALID_RESPONSE', async () => {
    const { api } = setup([ok({})])
    await assert.rejects(api.list(CASE_ID), (e: ApiError) => e.code === 'INVALID_RESPONSE')
  })
})

const FILE_TICKET = (n: number, overrides: Partial<UploadTicket> = {}): UploadTicket => ({
  file_id: `0000000${n}-0000-4000-8000-000000000000`,
  path: `${CASE_ID}/0000000${n}-0000-4000-8000-000000000000-file${n}.pdf`,
  kind: 'document',
  mime_type: 'application/pdf',
  size_bytes: 3,
  upload: { method: 'PUT', url: `https://storage.example.test/upload/${n}?token=t${n}`, token: `t${n}`, content_type: 'application/pdf' },
  ...overrides,
})

describe('declareUploads  (step 1: POST /cases/{id}/documents/uploads)', () => {
  const declared = [{ name: 'a.pdf', kind: 'document', mime_type: 'application/pdf', size_bytes: 3 }]

  it('sends { files } with the key, and reads one ticket per file', async () => {
    const { api, calls } = setup([ok({ expires_in_seconds: 7200, files: [FILE_TICKET(1)] })])
    const session = await api.declareUploads(CASE_ID, declared, KEY)

    assert.equal(calls[0].url, `${BASE}/uploads`)
    assert.equal(calls[0].method, 'POST')
    assert.deepEqual(JSON.parse(calls[0].body ?? ''), { files: declared })
    assert.equal(header(calls[0], 'Idempotency-Key'), KEY)
    assert.equal(session.expiresInSeconds, 7200)
    assert.equal(session.tickets[0].path, FILE_TICKET(1).path)
    assert.equal(session.tickets[0].upload.url, FILE_TICKET(1).upload.url)
  })

  it('a ticket that is missing what an upload needs makes the whole answer invalid', async () => {
    const broken = { ...FILE_TICKET(1), upload: { method: 'PUT' } }
    const { api } = setup([ok({ expires_in_seconds: 7200, files: [broken] })])
    await assert.rejects(api.declareUploads(CASE_ID, declared, KEY), (e: ApiError) => e.code === 'INVALID_RESPONSE')
  })

  it('403 (not assigned) and 503 (storage down) come through with their sentences', async () => {
    const { api } = setup([fail(403, 'INSUFFICIENT_PERMISSIONS'), fail(503, 'EXTERNAL_SERVICE_ERROR')])
    await assert.rejects(api.declareUploads(CASE_ID, declared, KEY), (e: ApiError) => e.kind === 'forbidden')
    await assert.rejects(api.declareUploads(CASE_ID, declared, KEY), (e: ApiError) => e.kind === 'unavailable')
  })
})

describe('registerDocuments  (step 3: POST /cases/{id}/documents)', () => {
  it('sends the files with each path UNCHANGED and the key; returns the documents', async () => {
    const files = buildRegisterFiles([{ ticket: FILE_TICKET(1), name: 'a.pdf', description: ' the signed lease ' }])
    const { api, calls } = setup([ok({ documents: [RAW_DOC] }, 201)])
    const docs = await api.registerDocuments(CASE_ID, files, KEY)

    assert.equal(calls[0].url, BASE)
    assert.equal(calls[0].method, 'POST')
    assert.equal(header(calls[0], 'Idempotency-Key'), KEY)
    assert.deepEqual(JSON.parse(calls[0].body ?? ''), {
      files: [
        {
          path: FILE_TICKET(1).path,
          kind: 'document',
          original_name: 'a.pdf',
          mime_type: 'application/pdf',
          size_bytes: 3,
          description: 'the signed lease',
        },
      ],
    })
    assert.equal(docs[0].id, DOC_ID)
  })

  it('an empty description is left out; the path is never rebuilt', () => {
    const [file] = buildRegisterFiles([{ ticket: FILE_TICKET(2), name: 'b.pdf', description: '   ' }])
    assert.equal('description' in file, false)
    assert.equal(file.path, FILE_TICKET(2).path)
  })

  it('409: a file can be registered once', async () => {
    const { api } = setup([fail(409, 'CONFLICT', 'A file in this list is already registered')])
    await assert.rejects(api.registerDocuments(CASE_ID, [], KEY), (e: ApiError) => e.kind === 'conflict' && /already registered/.test(e.message))
  })
})

describe('getLink  (GET /cases/{id}/documents/{docId}/link)', () => {
  it('returns the url and how long it lasts (5 minutes), and nothing else to keep', async () => {
    const { api, calls } = setup([ok({ document: RAW_DOC, url: 'https://storage.example.test/signed?token=abc', expires_in_seconds: 300 })])
    const link = await api.getLink(CASE_ID, DOC_ID)
    assert.equal(calls[0].url, `${BASE}/${DOC_ID}/link`)
    assert.deepEqual(link, { url: 'https://storage.example.test/signed?token=abc', expiresInSeconds: 300 })
  })

  it('refuses a link that is not https instead of handing it to the browser', async () => {
    const { api } = setup([ok({ document: RAW_DOC, url: 'http://evil.example.test/x', expires_in_seconds: 300 })])
    await assert.rejects(api.getLink(CASE_ID, DOC_ID), (e: ApiError) => e.code === 'INVALID_RESPONSE')
  })

  it('503: file storage is down', async () => {
    const { api } = setup([fail(503, 'EXTERNAL_SERVICE_ERROR')])
    await assert.rejects(api.getLink(CASE_ID, DOC_ID), (e: ApiError) => e.kind === 'unavailable')
  })
})

describe('remove  (POST /cases/{id}/documents/{docId}/remove: hides, with a reason)', () => {
  it('sends the reason, no Idempotency-Key, and returns the document with its removed block', async () => {
    const removed = { ...RAW_DOC, removed: { at: '2026-12-14T09:00:00.000Z', by: { id: 'u1', full_name: 'Sup' }, reason: 'Wrong case' } }
    const { api, calls } = setup([ok({ document: removed })])
    const doc = await api.remove(CASE_ID, DOC_ID, 'Wrong case')
    assert.equal(calls[0].url, `${BASE}/${DOC_ID}/remove`)
    assert.equal(calls[0].method, 'POST')
    assert.deepEqual(JSON.parse(calls[0].body ?? ''), { reason: 'Wrong case' })
    assert.equal(header(calls[0], 'Idempotency-Key'), undefined)
    assert.equal(doc.removed?.reason, 'Wrong case')
  })

  it('403 for an assigned paralegal; 409 when it is already hidden', async () => {
    const { api } = setup([fail(403, 'INSUFFICIENT_PERMISSIONS'), fail(409, 'CONFLICT', 'The document is already hidden')])
    await assert.rejects(api.remove(CASE_ID, DOC_ID, 'Wrong case'), (e: ApiError) => e.kind === 'forbidden')
    await assert.rejects(api.remove(CASE_ID, DOC_ID, 'Wrong case'), (e: ApiError) => e.kind === 'conflict' && /already hidden/.test(e.message))
  })
})

/* ------------------------------------------------------------ the 3-step runner */

const makeFile = (name: string, type: string, bytes = 3) => Object.assign(new Blob(['x'.repeat(bytes)], { type }), { name })

function item(id: string, name: string, overrides: Partial<UploadItem> = {}): UploadItem {
  return { id, file: makeFile(name, 'application/pdf'), description: '', status: 'ready', error: null, ticket: null, ...overrides }
}

/** A fake of the whole server: step 1, the PUTs (through uploadToSignedUrl, so Content-Type/credentials are checked), step 3. */
function fakeWorld(options: { failPut?: (url: string) => boolean; failRegister?: Reply[]; failDeclare?: Reply[] } = {}) {
  const log: string[] = []
  const declares: unknown[] = []
  const registers: unknown[] = []
  const puts: { url: string; headers: Record<string, string>; credentials?: string }[] = []
  const keys = { declare: [] as string[], register: [] as string[] }
  let ticketCount = 0
  const failRegister = options.failRegister ?? []
  const failDeclare = options.failDeclare ?? []

  const api = {
    async declareUploads(_caseId: string, files: readonly unknown[], key: string) {
      log.push('declare')
      keys.declare.push(key)
      declares.push(files)
      const failure = failDeclare.shift()
      if (failure) throw new ApiError('Storage is down. Try again shortly.', 'EXTERNAL_SERVICE_ERROR', 503)
      const tickets = files.map(() => FILE_TICKET(++ticketCount))
      return { tickets, expiresInSeconds: 7200 }
    },
    async registerDocuments(_caseId: string, files: readonly unknown[], key: string) {
      log.push('register')
      keys.register.push(key)
      registers.push(files)
      if (failRegister.shift()) throw new ApiError('A file is missing from storage.', 'VALIDATION_ERROR', 400)
      return []
    },
  }
  const fetch = async (url: string, init: RequestInit = {}) => {
    puts.push({ url, headers: init.headers as Record<string, string>, credentials: init.credentials })
    log.push('put')
    return new Response(null, { status: options.failPut?.(url) ? 500 : 200 })
  }
  const upload = (ticket: UploadTicket, blob: Blob) => uploadToSignedUrl(ticket, blob, { fetch })
  return { api, upload, log, declares, registers, puts, keys }
}

/** Applies each patch to a copy of the list, the way the page's hook does. */
function follow(items: UploadItem[]) {
  const state = new Map(items.map((i) => [i.id, { ...i }]))
  return {
    patch: (id: string, change: Partial<UploadItem>) => Object.assign(state.get(id)!, change),
    status: (id: string) => state.get(id)!.status,
    error: (id: string) => state.get(id)!.error,
  }
}

describe('runUploads: declare, PUT each file, register what arrived', () => {
  it('happy path: one declare, one PUT per file with only Content-Type and no cookies, one register with the paths unchanged', async () => {
    const world = fakeWorld()
    const items = [item('a', 'a.pdf'), item('b', 'b.pdf')]
    const seen = follow(items)
    const outcome = await runUploads(
      { caseId: CASE_ID, api: world.api, upload: world.upload, declareKeys: createIdempotencyKeeper(), registerKeys: createIdempotencyKeeper(), concurrency: 1 },
      items,
      null,
      seen.patch,
    )

    assert.deepEqual(world.log, ['declare', 'put', 'put', 'register'])
    assert.deepEqual(outcome, { registered: 2, registerError: null, listProblem: null })
    assert.equal(seen.status('a'), 'done')
    assert.equal(seen.status('b'), 'done')
    for (const put of world.puts) {
      assert.deepEqual(Object.keys(put.headers), ['Content-Type'], 'the storage service gets only Content-Type, never the token')
      assert.equal(put.credentials, 'omit')
    }
    const registered = world.registers[0] as { path: string; original_name: string }[]
    assert.deepEqual(registered.map((f) => f.path), [FILE_TICKET(1).path, FILE_TICKET(2).path])
    assert.deepEqual(registered.map((f) => f.original_name), ['a.pdf', 'b.pdf'])
  })

  it('one file failing does not lose the others: the finished one is registered, the failed one is marked and can be retried', async () => {
    const world = fakeWorld({ failPut: (url) => url.includes('/upload/2') })
    const items = [item('a', 'a.pdf'), item('b', 'b.pdf')]
    const seen = follow(items)
    const deps = { caseId: CASE_ID, api: world.api, upload: world.upload, declareKeys: createIdempotencyKeeper(), registerKeys: createIdempotencyKeeper(), concurrency: 1 }

    const first = await runUploads(deps, items, null, seen.patch)
    assert.equal(first.registered, 1)
    assert.equal(seen.status('a'), 'done')
    assert.equal(seen.status('b'), 'failed')
    assert.match(seen.error('b') ?? '', /./)
    assert.equal((world.registers[0] as unknown[]).length, 1, 'only the file that arrived was registered')

    // Retry just the failed file: it is declared AGAIN (a new single-use link), the finished one is not uploaded again.
    const retryItems = items.map((i) => ({ ...i, status: seen.status(i.id), ticket: null }))
    const retried = follow(retryItems)
    world.puts.length = 0
    const second = await runUploads({ ...deps, upload: (t, b) => uploadToSignedUrl(t, b, { fetch: async () => new Response(null, { status: 200 }) }) }, retryItems, new Set(['b']), retried.patch)
    assert.equal(second.registered, 1)
    assert.equal(retried.status('b'), 'done')
    assert.equal(world.declares.length, 2)
    assert.equal((world.declares[1] as unknown[]).length, 1, 'only the failed file is declared again')
    assert.equal(world.keys.declare[0] === world.keys.declare[1], false, 'a new declaration is a new thing: a new key')
    assert.equal(world.puts.length, 0, 'the finished file was not uploaded again')
  })

  it('a step 1 failure marks every file failed with the sentence, uploads nothing, registers nothing', async () => {
    const world = fakeWorld({ failDeclare: [{ status: 503 }] })
    const items = [item('a', 'a.pdf')]
    const seen = follow(items)
    const outcome = await runUploads(
      { caseId: CASE_ID, api: world.api, upload: world.upload, declareKeys: createIdempotencyKeeper(), registerKeys: createIdempotencyKeeper() },
      items,
      null,
      seen.patch,
    )
    assert.equal(seen.status('a'), 'failed')
    assert.match(seen.error('a') ?? '', /Storage is down/)
    assert.deepEqual(world.log, ['declare'])
    assert.equal(outcome.registered, 0)
  })

  it('a step 1 retry after a lost answer reuses the SAME key; after it succeeds the next declaration has a new one', async () => {
    const world = fakeWorld({ failDeclare: [{ status: 503 }] })
    const declareKeys = createIdempotencyKeeper()
    const registerKeys = createIdempotencyKeeper()
    const items = [item('a', 'a.pdf')]
    const first = follow(items)
    await runUploads({ caseId: CASE_ID, api: world.api, upload: world.upload, declareKeys, registerKeys }, items, null, first.patch)

    const again = items.map((i) => ({ ...i, status: first.status(i.id) }))
    await runUploads({ caseId: CASE_ID, api: world.api, upload: world.upload, declareKeys, registerKeys }, again, null, follow(again).patch)
    assert.equal(world.keys.declare.length, 2)
    assert.equal(world.keys.declare[0], world.keys.declare[1], 'the failed attempt is retried with the same key')

    const third = items.map((i) => ({ ...i, status: 'ready' as const }))
    await runUploads({ caseId: CASE_ID, api: world.api, upload: world.upload, declareKeys, registerKeys }, third, null, follow(third).patch)
    assert.notEqual(world.keys.declare[2], world.keys.declare[1], 'after a success a declaration is a new thing')
  })

  it('a step 3 failure keeps the files uploaded; trying again registers them with the SAME key and uploads nothing', async () => {
    const world = fakeWorld({ failRegister: [{}] })
    const items = [item('a', 'a.pdf')]
    const seen = follow(items)
    const deps = { caseId: CASE_ID, api: world.api, upload: world.upload, declareKeys: createIdempotencyKeeper(), registerKeys: createIdempotencyKeeper() }

    const first = await runUploads(deps, items, null, seen.patch)
    assert.equal(first.registered, 0)
    assert.match(first.registerError ?? '', /missing from storage/)
    assert.equal(seen.status('a'), 'uploaded')
    assert.match(seen.error('a') ?? '', /missing from storage/)

    const putsBefore = world.puts.length
    const retry = items.map((i) => ({ ...i, status: seen.status(i.id), ticket: FILE_TICKET(1) }))
    const second = await runUploads(deps, retry, null, follow(retry).patch)
    assert.equal(second.registered, 1)
    assert.equal(world.puts.length, putsBefore, 'nothing was uploaded again')
    assert.equal(world.declares.length, 1, 'nothing was declared again')
    assert.equal(world.keys.register[0], world.keys.register[1])
  })

  it('refuses a list that breaks a documented limit before sending anything', async () => {
    const world = fakeWorld()
    const items = [item('a', 'virus.exe')]
    items[0].file = makeFile('virus.exe', 'application/x-msdownload')
    const outcome = await runUploads(
      { caseId: CASE_ID, api: world.api, upload: world.upload, declareKeys: createIdempotencyKeeper(), registerKeys: createIdempotencyKeeper() },
      items,
      null,
      follow(items).patch,
    )
    assert.match(outcome.listProblem ?? '', /not accepted/)
    assert.deepEqual(world.log, [])
  })
})

/* ------------------------------------------------------------------ form rules */

describe('checkDocumentFiles: the documented limits, per file, before anything is sent', () => {
  const MB = 1024 * 1024
  const f = (name: string, type: string, size = 1000) => ({ name, type, size })

  it('accepts documents (PDF, Word, Excel, text), images and audio; reports each problem against its file', () => {
    const check = checkDocumentFiles([f('a.pdf', 'application/pdf'), f('b.xlsx', ''), f('c.exe', 'application/x-msdownload'), f('d.png', 'image/png', 26 * MB)])
    assert.equal(check.byFile[0], undefined)
    assert.equal(check.byFile[1], undefined, 'Excel is allowed for case documents')
    assert.match(check.byFile[2], /not accepted/)
    assert.match(check.byFile[3], /larger than 25 MB/)
    assert.deepEqual(check.general, [])
  })

  it('audio may be 50 MB; at most 10 files', () => {
    assert.deepEqual(checkDocumentFiles([f('a.mp3', 'audio/mpeg', 50 * MB)]).byFile, {})
    const eleven = Array.from({ length: 11 }, (_, i) => f(`${i}.pdf`, 'application/pdf'))
    assert.equal(DOCUMENT_LIMITS.maxFiles, 10)
    assert.match(checkDocumentFiles(eleven).general[0], /at most 10/)
    assert.match(checkDocumentFiles([]).general[0], /at least one/i)
  })

  it('the file input accepts what the API accepts', () => {
    for (const mime of ['application/pdf', 'image/heic', 'audio/mpeg', 'application/vnd.ms-excel']) assert.ok(DOCUMENT_ACCEPT.includes(mime), mime)
  })
})

describe('validateRemoveReason: hiding needs a reason of 2 to 1000 characters', () => {
  it('trims and accepts', () => assert.deepEqual(validateRemoveReason('  Wrong case  ').body, { reason: 'Wrong case' }))
  it('refuses too short, empty and too long', () => {
    assert.ok(validateRemoveReason('x').errors.reason)
    assert.ok(validateRemoveReason('   ').errors.reason)
    assert.ok(validateRemoveReason('x'.repeat(1001)).errors.reason)
    assert.equal(validateRemoveReason('x'.repeat(1000)).body !== null, true)
  })
})

describe('formatDuration', () => {
  it('shows a voice note\'s length', () => {
    assert.equal(formatDuration(75), '1:15')
    assert.equal(formatDuration(3725), '1:02:05')
    assert.equal(formatDuration(null), '')
  })
})
