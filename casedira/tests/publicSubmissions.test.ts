// Run with: npm test
// The public case-submission service against a scripted fake server: no network. Each assertion is
// something the OpenAPI document says about GET /public/focus-areas, POST /public/submissions/uploads,
// POST /public/submissions, POST /public/submissions/status, and about the shared upload helpers.
import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { buildSubmissionBody, emptySubmissionForm } from '../src/forms/publicSubmission.ts'
import { createHttpClient } from '../src/http/client.ts'
import { ApiError } from '../src/http/errors.ts'
import { isValidIdempotencyKey } from '../src/http/idempotency.ts'
import { createPublicFocusAreasApi } from '../src/services/publicFocusAreas.ts'
import { createPublicSubmissionsApi } from '../src/services/publicSubmissions.ts'
import { parseTickets, uploadFiles, type FileUploadState } from '../src/services/publicUploads.ts'

interface Reply {
  status?: number
  json?: unknown
  headers?: Record<string, string>
  network?: boolean
}
interface Call {
  url: string
  method: string
  headers: Record<string, string>
  body: string | undefined
  credentials?: string
  cache?: string
}

const ok = (data: unknown, status = 200, headers?: Record<string, string>): Reply => ({ status, json: { success: true, data }, headers })
const fail = (status: number, code: string, message = 'm', details?: unknown, headers?: Record<string, string>): Reply => ({
  status,
  json: { success: false, error: { code, message, ...(details ? { details } : {}) }, timestamp: 'now' },
  headers,
})

function setup(script: Reply[], fallback: Reply = ok({})) {
  const calls: Call[] = []
  const fetch = async (url: string, init: RequestInit = {}) => {
    calls.push({
      url,
      method: init.method ?? 'GET',
      headers: { ...(init.headers as Record<string, string>) },
      body: init.body as string | undefined,
      credentials: init.credentials,
      cache: init.cache,
    })
    const reply = script.shift() ?? fallback
    if (reply.network) throw new TypeError('fetch failed')
    return new Response(reply.json === undefined ? null : JSON.stringify(reply.json), { status: reply.status ?? 200, headers: reply.headers })
  }
  const http = createHttpClient({ baseUrl: 'https://api.example.test/api/v1', fetch, sleep: async () => {} })
  // A staff member signed in in this browser must NOT leak their token into a public call.
  http.setToken('staff-access-token')
  return { http, calls, submissions: createPublicSubmissionsApi(http, { allowHttp: true }), focusAreas: createPublicFocusAreasApi(http) }
}

const header = (call: Call, name: string) => Object.entries(call.headers).find(([k]) => k.toLowerCase() === name.toLowerCase())?.[1]

const KEY = '7d9e2f3a-1b4c-4d5e-8f6a-9b0c1d2e3f4a'
const SUBMISSION_ID = '5f6a7b8c-9d0e-4f1a-8b2c-3d4e5f6a7b8c'
const TICKET = {
  file_id: '0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d',
  path: `${SUBMISSION_ID}/0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d-photo.jpg`,
  kind: 'image',
  mime_type: 'image/jpeg',
  size_bytes: 5,
  upload: { method: 'PUT', url: 'https://storage.example.test/upload?token=abc', token: 'abc', content_type: 'image/jpeg' },
}
const RECEIPT = { reference: 'CD-2026-7K3F9Q', access_code: 'K7M2-9QXA-R4TP-W8NB', notice: 'We will be in touch.' }

describe('GET /public/focus-areas', () => {
  it('is public, may use the browser cache (the only GET that may) and keeps id, name and description', async () => {
    const { focusAreas, calls } = setup([
      ok({
        focus_areas: [
          { id: 'f1', name: 'Housing', description: 'Evictions and rent' },
          { id: 'f2', name: 'Work', description: null },
          { id: 'f3', name: '', description: 'no name: dropped' },
          { name: 'no id: dropped' },
          'junk',
        ],
      }),
    ])
    const areas = await focusAreas.list()
    assert.deepEqual(areas, [
      { id: 'f1', name: 'Housing', description: 'Evictions and rent' },
      { id: 'f2', name: 'Work', description: null },
    ])
    const [c] = calls
    assert.equal(c.url, 'https://api.example.test/api/v1/public/focus-areas')
    assert.equal(c.method, 'GET')
    assert.equal(c.cache, 'default')
    assert.equal(header(c, 'Authorization'), undefined)
    assert.equal(header(c, 'Idempotency-Key'), undefined)
  })

  it('429 says how long to wait; a missing list is an empty list', async () => {
    const limited = setup([fail(429, 'RATE_LIMIT_EXCEEDED', 'x', undefined, { 'Retry-After': '30' })])
    await assert.rejects(limited.focusAreas.list(), (e: ApiError) => e.kind === 'rate_limited' && /30 seconds/.test(e.message))
    assert.deepEqual(await setup([ok({})]).focusAreas.list(), [])
  })
})

describe('declareUploads  (POST /public/submissions/uploads)', () => {
  const FILES = [{ name: 'photo.jpg', kind: 'image', mime_type: 'image/jpeg', size_bytes: 5 }]

  it('sends the declared files and the CAPTCHA token, with the key it is given and NO access token', async () => {
    const { submissions, calls } = setup([ok({ submission_id: SUBMISSION_ID, expires_in_seconds: 7200, files: [TICKET] })])
    const result = await submissions.declareUploads(FILES, 'turnstile-token', KEY)

    const [c] = calls
    assert.equal(c.url, 'https://api.example.test/api/v1/public/submissions/uploads')
    assert.equal(c.method, 'POST')
    assert.deepEqual(JSON.parse(c.body ?? ''), { captcha_token: 'turnstile-token', files: FILES })
    assert.equal(header(c, 'Idempotency-Key'), KEY)
    assert.equal(header(c, 'Authorization'), undefined, 'a public call never carries the staff token')
    assert.equal(c.credentials, 'include')
    assert.equal(result.submissionId, SUBMISSION_ID)
    assert.equal(result.tickets.length, 1)
    assert.equal(result.tickets[0].path, TICKET.path)
  })

  it('leaves captcha_token out when the widget produced none', async () => {
    const { submissions, calls } = setup([ok({ submission_id: SUBMISSION_ID, files: [TICKET] })])
    await submissions.declareUploads(FILES, undefined, KEY)
    assert.deepEqual(Object.keys(JSON.parse(calls[0].body ?? '')), ['files'])
  })

  it('a lost answer is retried ONCE with the SAME key', async () => {
    const { submissions, calls } = setup([{ network: true }, ok({ submission_id: SUBMISSION_ID, files: [TICKET] }, 200, { 'Idempotent-Replayed': 'true' })])
    await submissions.declareUploads(FILES, 't', KEY)
    assert.equal(calls.length, 2)
    assert.equal(header(calls[0], 'Idempotency-Key'), KEY)
    assert.equal(header(calls[1], 'Idempotency-Key'), KEY)
  })

  it('an answer that is not what the document describes is INVALID_RESPONSE', async () => {
    for (const data of [{ files: [TICKET] }, { submission_id: SUBMISSION_ID }, { submission_id: SUBMISSION_ID, files: [{ ...TICKET, upload: null }] }, { submission_id: SUBMISSION_ID, files: [TICKET, TICKET] }]) {
      const { submissions } = setup([ok(data)])
      await assert.rejects(submissions.declareUploads(FILES, 't', KEY), (e: ApiError) => e.code === 'INVALID_RESPONSE')
    }
  })

  it('400 (a failed CAPTCHA or a file rule), 403 (origin), 429 and 503 are errors with their own words', async () => {
    const captcha = setup([fail(400, 'VALIDATION_ERROR', 'Validation failed', [{ field: 'captcha_token', message: 'The security check failed' }])])
    await assert.rejects(captcha.submissions.declareUploads(FILES, 't', KEY), (e: ApiError) => e.kind === 'validation' && /security check failed/.test(e.message))
    const origin = setup([fail(403, 'FORBIDDEN', 'Origin not allowed')])
    await assert.rejects(origin.submissions.declareUploads(FILES, 't', KEY), (e: ApiError) => e.kind === 'forbidden' && /isn't allowed/.test(e.message))
    const limited = setup([fail(429, 'RATE_LIMIT_EXCEEDED', 'x', undefined, { 'Retry-After': '90' })])
    await assert.rejects(limited.submissions.declareUploads(FILES, 't', KEY), (e: ApiError) => /2 minutes/.test(e.message))
    const down = setup([fail(503, 'EXTERNAL_SERVICE_ERROR')])
    await assert.rejects(down.submissions.declareUploads(FILES, 't', KEY), (e: ApiError) => e.kind === 'unavailable')
  })
})

describe('sendFile  (PUT to the signed link)', () => {
  it('sends only Content-Type, no cookies and no access token, to the link the server gave', async () => {
    const seen: { url: string; init: RequestInit }[] = []
    const http = createHttpClient({ baseUrl: 'https://api.example.test/api/v1', fetch: async () => new Response('{}') })
    http.setToken('staff-access-token')
    const api = createPublicSubmissionsApi(http, { fetch: async (url, init) => (seen.push({ url, init: init! }), new Response(null, { status: 200 })) })
    await api.sendFile(parseTickets([TICKET])![0], new Blob(['12345']))
    assert.equal(seen.length, 1)
    assert.equal(seen[0].url, TICKET.upload.url)
    assert.equal(seen[0].init.method, 'PUT')
    assert.deepEqual(seen[0].init.headers, { 'Content-Type': 'image/jpeg' })
    assert.equal(seen[0].init.credentials, 'omit')
  })
})

describe('submit  (POST /public/submissions)', () => {
  const body = () =>
    buildSubmissionBody(
      { ...emptySubmissionForm(), submitterType: 'individual', name: 'Amaka Obi', relationship: 'self', email: 'amaka@example.com', phone: '+234 803 555 0142', contactMethod: 'sms', country: 'ng', state: 'Lagos', title: 'Unpaid wages', description: 'My employer has not paid me for three months.', incidentCountry: 'ng', incidentState: 'Lagos', acknowledgedNoAttorneyClient: true, consentToContact: true },
      { submissionId: SUBMISSION_ID, files: [{ path: TICKET.path, kind: 'image', original_name: 'photo.jpg', mime_type: 'image/jpeg', size_bytes: 5 }] },
    )

  it('sends the case and the CAPTCHA token with the key, and returns the reference and access code', async () => {
    const { submissions, calls } = setup([ok(RECEIPT, 201)])
    const receipt = await submissions.submit(body(), 'turnstile-token-2', KEY)

    const [c] = calls
    assert.equal(c.url, 'https://api.example.test/api/v1/public/submissions')
    assert.equal(c.method, 'POST')
    const sent = JSON.parse(c.body ?? '')
    assert.equal(sent.captcha_token, 'turnstile-token-2')
    assert.equal(sent.submission_id, SUBMISSION_ID)
    assert.equal(sent.files[0].path, TICKET.path, 'the path goes back unchanged')
    assert.equal(sent.submitter.country, 'NG')
    assert.equal(sent.consent.acknowledged_no_attorney_client, true)
    assert.equal(header(c, 'Idempotency-Key'), KEY)
    assert.ok(isValidIdempotencyKey(header(c, 'Idempotency-Key') ?? ''))
    assert.equal(header(c, 'Authorization'), undefined)
    assert.deepEqual(receipt, { reference: 'CD-2026-7K3F9Q', accessCode: 'K7M2-9QXA-R4TP-W8NB', notice: 'We will be in touch.' })
  })

  it('does not put the CAPTCHA token in the body it was given (so the idempotency fingerprint stays stable)', async () => {
    const original = body()
    const { submissions } = setup([ok(RECEIPT, 201)])
    await submissions.submit(original, 'token', KEY)
    assert.equal('captcha_token' in original, false)
  })

  it('a replayed answer (a retry after a lost one) is the same receipt', async () => {
    const { submissions, calls } = setup([{ network: true }, ok(RECEIPT, 201, { 'Idempotent-Replayed': 'true' })])
    const receipt = await submissions.submit(body(), 't', KEY)
    assert.equal(calls.length, 2)
    assert.equal(header(calls[1], 'Idempotency-Key'), KEY)
    assert.equal(receipt.reference, 'CD-2026-7K3F9Q')
  })

  it('an answer without a reference or an access code is INVALID_RESPONSE', async () => {
    for (const data of [{ reference: 'CD-2026-7K3F9Q' }, { access_code: 'K7M2-9QXA-R4TP-W8NB' }, {}, null]) {
      const { submissions } = setup([ok(data, 201)])
      await assert.rejects(submissions.submit(body(), 't', KEY), (e: ApiError) => e.code === 'INVALID_RESPONSE')
    }
  })

  it('400 field details, 409, 413, 422 and 429 keep their meaning', async () => {
    const invalid = setup([fail(400, 'VALIDATION_ERROR', 'Validation failed', [{ field: 'consent.version', message: 'Notice out of date' }, { field: 'submitter.phone', message: 'Not a real phone number' }])])
    await assert.rejects(invalid.submissions.submit(body(), 't', KEY), (e: ApiError) => {
      assert.equal(e.kind, 'validation')
      assert.deepEqual(Object.fromEntries((e.details as { field: string; message: string }[]).map((d) => [d.field, d.message])), {
        'consent.version': 'Notice out of date',
        'submitter.phone': 'Not a real phone number',
      })
      return true
    })
    const used = setup([fail(409, 'CONFLICT', 'This submission_id was already used.')])
    await assert.rejects(used.submissions.submit(body(), 't', KEY), (e: ApiError) => e.kind === 'conflict' && /already used/.test(e.message))
    const big = setup([fail(413, 'INVALID_INPUT', 'too big')])
    await assert.rejects(big.submissions.submit(body(), 't', KEY), (e: ApiError) => e.kind === 'payload_too_large')
    const reused = setup([fail(422, 'IDEMPOTENCY_KEY_REUSED')])
    await assert.rejects(reused.submissions.submit(body(), 't', KEY), (e: ApiError) => e.kind === 'idempotency_key_reused')
    const limited = setup([fail(429, 'RATE_LIMIT_EXCEEDED', 'x', undefined, { 'Retry-After': '3600' })])
    await assert.rejects(limited.submissions.submit(body(), 't', KEY), (e: ApiError) => e.kind === 'rate_limited' && /60 minutes/.test(e.message))
    assert.equal(limited.calls.length, 1, '429 is not retried')
  })
})

describe('checkStatus  (POST /public/submissions/status)', () => {
  const FORM = { reference: ' cd-2026-7k3f9q ', accessCode: ' k7m2-9qxa-r4tp-w8nb ' }

  it('posts the reference and access code in the BODY (never the URL), without a key or a token', async () => {
    const { submissions, calls } = setup([
      ok({ reference: 'CD-2026-7K3F9Q', status: 'under_review', submitted_at: '2026-12-10T09:00:00.000Z', updated_at: '2026-12-11T10:00:00.000Z', message: 'We need one more document.' }),
    ])
    const status = await submissions.checkStatus(FORM)

    const [c] = calls
    assert.equal(c.url, 'https://api.example.test/api/v1/public/submissions/status')
    assert.equal(c.method, 'POST')
    assert.deepEqual(JSON.parse(c.body ?? ''), { reference: 'cd-2026-7k3f9q', access_code: 'k7m2-9qxa-r4tp-w8nb' }, 'trimmed, otherwise as typed')
    assert.equal(c.url.includes('K7M2') || c.url.toLowerCase().includes('k7m2'), false)
    assert.equal(header(c, 'Authorization'), undefined)
    assert.equal(header(c, 'Idempotency-Key'), undefined)
    assert.deepEqual(status, {
      reference: 'CD-2026-7K3F9Q',
      status: 'under_review',
      submittedAt: '2026-12-10T09:00:00.000Z',
      updatedAt: '2026-12-11T10:00:00.000Z',
      message: 'We need one more document.',
      canWithdraw: null,
    })
  })

  it('a null or empty staff note is no note', async () => {
    const a = setup([ok({ reference: 'CD-1', status: 'received', submitted_at: 'a', updated_at: 'b', message: null })])
    assert.equal((await a.submissions.checkStatus(FORM)).message, null)
    const b = setup([ok({ reference: 'CD-1', status: 'received', submitted_at: 'a', updated_at: 'b', message: '   ' })])
    assert.equal((await b.submissions.checkStatus(FORM)).message, null)
  })

  it('404 uses the server\'s sentence and never says which of the two was wrong', async () => {
    const { submissions } = setup([fail(404, 'NOT_FOUND', 'No submission matches that reference and access code.')])
    await assert.rejects(submissions.checkStatus(FORM), (e: ApiError) => {
      assert.equal(e.status, 404)
      assert.equal(e.message, 'No submission matches that reference and access code.')
      assert.doesNotMatch(e.message, /reference (is|was) (wrong|incorrect)|code (is|was) (wrong|incorrect)/i)
      return true
    })
    // Without a server sentence the fallback names both.
    const bare = setup([fail(404, 'NOT_FOUND', '')])
    await assert.rejects(bare.submissions.checkStatus(FORM), (e: ApiError) => /reference and access code/.test(e.message) && !/not exist/.test(e.message))
  })

  it('429 says how long to wait, and is not retried', async () => {
    const { submissions, calls } = setup([fail(429, 'RATE_LIMIT_EXCEEDED', 'x', undefined, { 'Retry-After': '600' })])
    await assert.rejects(submissions.checkStatus(FORM), (e: ApiError) => e.kind === 'rate_limited' && /10 minutes/.test(e.message))
    assert.equal(calls.length, 1)
  })

  it('an answer without a status is INVALID_RESPONSE', async () => {
    const { submissions } = setup([ok({ reference: 'CD-1' })])
    await assert.rejects(submissions.checkStatus(FORM), (e: ApiError) => e.code === 'INVALID_RESPONSE')
  })
})

describe('parseTickets', () => {
  it('keeps what the document describes and refuses anything else', () => {
    const [ticket] = parseTickets([TICKET])!
    assert.equal(ticket.file_id, TICKET.file_id)
    assert.equal(ticket.upload.url, TICKET.upload.url)
    assert.equal(ticket.upload.content_type, 'image/jpeg')
    assert.equal(parseTickets('nope'), null)
    assert.equal(parseTickets([{ ...TICKET, size_bytes: '5' }]), null)
    assert.equal(parseTickets([{ ...TICKET, upload: { method: 'PUT', url: 1, content_type: 'x' } }]), null)
    assert.deepEqual(parseTickets([]), [])
  })
})

describe('uploadFiles  (per-file state, a failure does not stop the others)', () => {
  const tickets = [0, 1, 2].map((i) => ({ ...parseTickets([TICKET])![0], file_id: `f${i}` }))
  const blobs = [new Blob(['a']), new Blob(['b']), new Blob(['c'])]

  it('reports each file as uploading then done', async () => {
    const log: string[] = []
    const result = await uploadFiles({
      tickets,
      blobs,
      send: async () => {},
      onState: (i, state) => log.push(`${i}:${state}`),
    })
    assert.deepEqual(result, { done: [0, 1, 2], failed: [] })
    for (const i of [0, 1, 2]) {
      assert.ok(log.indexOf(`${i}:uploading`) < log.indexOf(`${i}:done`))
    }
  })

  it('a failed file is marked failed with its reason and the others still go through', async () => {
    const states = new Map<number, { state: FileUploadState; message?: string }>()
    const result = await uploadFiles({
      tickets,
      blobs,
      send: async (ticket) => {
        if (ticket.file_id === 'f1') throw new ApiError('A file was refused by the storage service: too big', 'UPLOAD_FAILED', 400)
      },
      onState: (i, state, message) => states.set(i, { state, message }),
    })
    assert.deepEqual(result, { done: [0, 2], failed: [1] })
    assert.deepEqual(states.get(1), { state: 'failed', message: 'A file was refused by the storage service: too big' })
    assert.equal(states.get(0)?.state, 'done')
    assert.equal(states.get(2)?.state, 'done')
  })

  it('a second attempt sends only the files that are not in `skip`', async () => {
    const sent: string[] = []
    const result = await uploadFiles({
      tickets,
      blobs,
      skip: new Set([0, 2]),
      send: async (ticket) => void sent.push(ticket.file_id),
      onState: () => {},
    })
    assert.deepEqual(sent, ['f1'])
    assert.deepEqual(result, { done: [1], failed: [] })
  })

  it('never has more than `concurrency` files in flight', async () => {
    let inFlight = 0
    let peak = 0
    await uploadFiles({
      tickets,
      blobs,
      concurrency: 2,
      send: async () => {
        inFlight++
        peak = Math.max(peak, inFlight)
        await new Promise((resolve) => setTimeout(resolve, 5))
        inFlight--
      },
      onState: () => {},
    })
    assert.ok(peak <= 2, `peak was ${peak}`)
  })
})
