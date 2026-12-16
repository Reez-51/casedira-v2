// Run with: npm test   (Node's built-in test runner; no extra dependencies)
// File rules and transfers (src/http/files.ts): the limits of the three upload endpoints.
import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { createHttpClient } from '../src/http/client.ts'
import { getFileLink } from '../src/http/download.ts'
import { ApiError } from '../src/http/errors.ts'
import { declareFiles, isSafeUrl, normalizeMime, uploadAll, uploadToSignedUrl, type UploadTicket } from '../src/http/files.ts'

const MB = 1024 * 1024
const file = (name: string, type: string, size = 1000) => ({ name, type, size })

describe('normalizeMime', () => {
  it('drops parameters and case; falls back to the extension when the browser gives no type', () => {
    assert.equal(normalizeMime('audio/webm;codecs=opus'), 'audio/webm')
    assert.equal(normalizeMime('Application/PDF'), 'application/pdf')
    assert.equal(normalizeMime('', 'IMG_0001.HEIC'), 'image/heic')
    assert.equal(normalizeMime('', 'noextension'), '')
  })
})

describe('declareFiles', () => {
  it('public submission: documents, images and voice notes, with the kind worked out', () => {
    const { declared, problems } = declareFiles(
      'submission',
      [file('a.pdf', 'application/pdf'), file('b.jpg', 'image/jpeg'), file('c.webm', 'audio/webm;codecs=opus')],
      { durations: [undefined, undefined, 30] },
    )
    assert.deepEqual(problems, [])
    assert.deepEqual(declared.map((d) => [d.kind, d.mime_type, d.duration_seconds]), [
      ['document', 'application/pdf', undefined],
      ['image', 'image/jpeg', undefined],
      ['audio', 'audio/webm', 30],
    ])
  })

  it('submission limits: 10 MB per document or image, 25 MB per voice note, 10 files, 50 MB together', () => {
    assert.equal(declareFiles('submission', [file('a.pdf', 'application/pdf', 10 * MB + 1)]).problems.length, 1)
    assert.equal(declareFiles('submission', [file('a.pdf', 'application/pdf', 10 * MB)]).problems.length, 0)
    assert.equal(declareFiles('submission', [file('a.mp3', 'audio/mpeg', 25 * MB)]).problems.length, 0)
    assert.equal(declareFiles('submission', [file('a.mp3', 'audio/mpeg', 25 * MB + 1)]).problems.length, 1)
    assert.equal(declareFiles('submission', Array.from({ length: 11 }, (_, i) => file(`${i}.txt`, 'text/plain'))).problems.length, 1)
    const big = Array.from({ length: 6 }, (_, i) => file(`${i}.mp3`, 'audio/mpeg', 9 * MB))
    assert.match(declareFiles('submission', big).problems.at(-1)!.reason, /together/)
  })

  it('rejects empty files, empty lists, spreadsheets (submission) and unknown types', () => {
    assert.equal(declareFiles('submission', []).problems.length, 1)
    assert.match(declareFiles('submission', [file('a.pdf', 'application/pdf', 0)]).problems[0].reason, /empty/)
    assert.match(declareFiles('submission', [file('a.xlsx', '')]).problems[0].reason, /not accepted/)
    assert.match(declareFiles('submission', [file('a.exe', 'application/x-msdownload')]).problems[0].reason, /not accepted/)
  })

  it('case documents also take Word/Excel up to 25 MB, audio up to 50 MB', () => {
    assert.equal(declareFiles('caseDocument', [file('a.xlsx', '')]).problems.length, 0)
    assert.equal(declareFiles('caseDocument', [file('a.pdf', 'application/pdf', 25 * MB)]).problems.length, 0)
    assert.equal(declareFiles('caseDocument', [file('a.pdf', 'application/pdf', 25 * MB + 1)]).problems.length, 1)
    assert.equal(declareFiles('caseDocument', [file('a.wav', 'audio/wav', 50 * MB)]).problems.length, 0)
  })

  it('voice-note length must be 1 second to 2 hours', () => {
    const f = [file('a.mp3', 'audio/mpeg')]
    assert.equal(declareFiles('submission', f, { durations: [7200] }).problems.length, 0)
    assert.equal(declareFiles('submission', f, { durations: [7201] }).problems.length, 1)
    assert.equal(declareFiles('submission', f, { durations: [0] }).problems.length, 1)
    assert.equal(declareFiles('submission', f, { durations: [1.5] }).problems.length, 1)
  })

  it('application: at most 5 files, 10 MB each, 30 MB together, PDF/Word/images, exactly one CV', () => {
    const cv = file('cv.pdf', 'application/pdf')
    assert.deepEqual(declareFiles('application', [cv], { applicationKinds: ['cv'] }).problems, [])
    assert.match(declareFiles('application', [cv], { applicationKinds: ['other'] }).problems[0].reason, /exactly one/i)
    assert.match(declareFiles('application', [cv, cv], { applicationKinds: ['cv', 'cv'] }).problems.at(-1)!.reason, /exactly one/i)
    assert.equal(declareFiles('application', [file('a.txt', 'text/plain')], { applicationKinds: ['cv'] }).problems.length, 1)
    assert.equal(declareFiles('application', [file('a.pdf', 'application/pdf', 10 * MB + 1)], { applicationKinds: ['cv'] }).problems.length, 1)
    const six = Array.from({ length: 6 }, (_, i) => file(`${i}.pdf`, 'application/pdf'))
    assert.equal(declareFiles('application', six, { applicationKinds: ['cv', 'other', 'other', 'other', 'other', 'other'] }).problems.length, 1)
    const heavy = Array.from({ length: 4 }, (_, i) => file(`${i}.pdf`, 'application/pdf', 9 * MB))
    assert.match(declareFiles('application', heavy, { applicationKinds: ['cv', 'other', 'other', 'other'] }).problems[0].reason, /together/)
  })
})

describe('uploading to a signed link', () => {
  const ticket = (over: Partial<UploadTicket['upload']> = {}, size = 5): UploadTicket => ({
    file_id: 'f1',
    path: 'p/f1.pdf',
    kind: 'document',
    mime_type: 'application/pdf',
    size_bytes: size,
    upload: { method: 'PUT', url: 'https://storage.example.test/upload?token=t', token: 't', content_type: 'application/pdf', ...over },
  })
  const blob = (n = 5) => new Blob([new Uint8Array(n)])

  it('PUTs the raw file with exactly the ticket\'s Content-Type, and no cookies and no Authorization', async () => {
    const seen: Array<{ url: string; init: RequestInit }> = []
    await uploadToSignedUrl(ticket(), blob(), { fetch: async (url, init) => (seen.push({ url, init: init! }), new Response(null, { status: 200 })) })
    assert.equal(seen[0].url, 'https://storage.example.test/upload?token=t')
    assert.equal(seen[0].init.method, 'PUT')
    assert.deepEqual(seen[0].init.headers, { 'Content-Type': 'application/pdf' })
    assert.equal(seen[0].init.credentials, 'omit')
  })

  it('refuses a link that is not https, a method that is not PUT, and a file that changed size', async () => {
    const never = async () => assert.fail('must not send')
    await assert.rejects(uploadToSignedUrl(ticket({ url: 'http://storage.example.test/x' }), blob(), { fetch: never }), (e: ApiError) => e.code === 'UPLOAD_FAILED')
    await assert.rejects(uploadToSignedUrl(ticket({ url: 'javascript:alert(1)' }), blob(), { fetch: never }), (e: ApiError) => e.code === 'UPLOAD_FAILED')
    await assert.rejects(uploadToSignedUrl(ticket({ method: 'POST' }), blob(), { fetch: never }), (e: ApiError) => e.code === 'UPLOAD_FAILED')
    await assert.rejects(uploadToSignedUrl(ticket(), blob(6), { fetch: never }), (e: ApiError) => e.code === 'UPLOAD_MISMATCH')
    assert.equal(isSafeUrl('https://a.test/x'), true)
    assert.equal(isSafeUrl('http://a.test/x'), false)
    assert.equal(isSafeUrl('http://a.test/x', true), true)
    assert.equal(isSafeUrl('not a url'), false)
  })

  it('a refusal by the storage service is UPLOAD_FAILED with its reason; no answer is NETWORK_ERROR', async () => {
    const refuse = async () => new Response(JSON.stringify({ message: 'mime type not supported' }), { status: 400 })
    await assert.rejects(uploadToSignedUrl(ticket(), blob(), { fetch: refuse }), (e: ApiError) => e.code === 'UPLOAD_FAILED' && e.status === 400 && /mime type not supported/.test(e.message))
    const down = async () => {
      throw new TypeError('x')
    }
    await assert.rejects(uploadToSignedUrl(ticket(), blob(), { fetch: down }), (e: ApiError) => e.code === 'NETWORK_ERROR')
  })

  it('uploadAll sends each file to its own ticket, a few at a time, and stops at the first failure', async () => {
    const tickets = Array.from({ length: 5 }, (_, i) => ({ ...ticket({ url: `https://storage.example.test/${i}` }) }))
    const blobs = tickets.map(() => blob())
    let active = 0
    let peak = 0
    const urls: string[] = []
    await uploadAll(tickets, blobs, {
      concurrency: 2,
      fetch: async (url) => {
        urls.push(url)
        active++
        peak = Math.max(peak, active)
        await new Promise((r) => setTimeout(r, 5))
        active--
        return new Response(null, { status: 200 })
      },
    })
    assert.deepEqual([...urls].sort(), tickets.map((t) => t.upload.url).sort())
    assert.equal(peak, 2)

    const sent: string[] = []
    await assert.rejects(
      uploadAll(tickets, blobs, {
        concurrency: 1,
        fetch: async (url) => {
          sent.push(url)
          return new Response(null, { status: sent.length === 2 ? 500 : 200 })
        },
      }),
      (e: ApiError) => e.code === 'UPLOAD_FAILED',
    )
    assert.equal(sent.length, 2)

    await assert.rejects(uploadAll(tickets, blobs.slice(1)), (e: ApiError) => e.code === 'UPLOAD_MISMATCH')
  })
})

describe('getFileLink', () => {
  const linkClient = (url: unknown) =>
    createHttpClient({
      baseUrl: 'https://api.example.test/api/v1',
      fetch: async () => new Response(JSON.stringify({ success: true, data: { document: { id: 'd' }, url, expires_in_seconds: 300 } }), { status: 200 }),
    })

  it('asks the API for the link and returns it with its lifetime', async () => {
    const link = await getFileLink(linkClient('https://storage.example.test/signed?token=t'), '/cases/c/documents/d/link')
    assert.equal(link.url, 'https://storage.example.test/signed?token=t')
    assert.equal(link.expires_in_seconds, 300)
  })

  it('refuses a link that is not https instead of handing it to the browser', async () => {
    await assert.rejects(getFileLink(linkClient('javascript:alert(1)'), '/x'), (e: ApiError) => e.code === 'INVALID_RESPONSE')
    await assert.rejects(getFileLink(linkClient('http://insecure.example.test/f'), '/x'), (e: ApiError) => e.code === 'INVALID_RESPONSE')
    await assert.rejects(getFileLink(linkClient(undefined), '/x'), (e: ApiError) => e.code === 'INVALID_RESPONSE')
  })
})
