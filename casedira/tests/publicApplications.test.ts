// Run with: npm test
// The public paralegal-application service against a scripted fake server: no network. Each assertion
// is something the OpenAPI document says about POST /public/applications/uploads, /public/applications,
// /public/applications/status and /public/applications/withdraw.
import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { buildApplicationBody, emptyApplicationForm } from '../src/forms/publicApplication.ts'
import { createHttpClient } from '../src/http/client.ts'
import { ApiError } from '../src/http/errors.ts'
import { createPublicApplicationsApi } from '../src/services/publicApplications.ts'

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
}

const ok = (data: unknown, status = 200, headers?: Record<string, string>): Reply => ({ status, json: { success: true, data }, headers })
const fail = (status: number, code: string, message = 'm', details?: unknown, headers?: Record<string, string>): Reply => ({
  status,
  json: { success: false, error: { code, message, ...(details ? { details } : {}) }, timestamp: 'now' },
  headers,
})

function setup(script: Reply[]) {
  const calls: Call[] = []
  const fetch = async (url: string, init: RequestInit = {}) => {
    calls.push({ url, method: init.method ?? 'GET', headers: { ...(init.headers as Record<string, string>) }, body: init.body as string | undefined })
    const reply = script.shift() ?? ok({})
    if (reply.network) throw new TypeError('fetch failed')
    return new Response(reply.json === undefined ? null : JSON.stringify(reply.json), { status: reply.status ?? 200, headers: reply.headers })
  }
  const http = createHttpClient({ baseUrl: 'https://api.example.test/api/v1', fetch, sleep: async () => {} })
  http.setToken('staff-access-token')
  return { api: createPublicApplicationsApi(http), calls }
}

const header = (call: Call, name: string) => Object.entries(call.headers).find(([k]) => k.toLowerCase() === name.toLowerCase())?.[1]

const KEY = '7d9e2f3a-1b4c-4d5e-8f6a-9b0c1d2e3f4a'
const APPLICATION_ID = '3d6f9a2b-5c18-4e7a-9b04-6a1c2d3e4f50'
const TICKET = {
  file_id: '8a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d',
  path: `${APPLICATION_ID}/8a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d-My_CV.pdf`,
  kind: 'cv',
  mime_type: 'application/pdf',
  size_bytes: 1234,
  upload: { method: 'PUT', url: 'https://storage.example.test/up', token: 't', content_type: 'application/pdf' },
}
const RECEIPT = { reference: 'PA-2026-7K3F9Q', access_code: 'K7M2-9QXA-R4TP-W8NB', notice: 'Thank you.' }
const FORM = { reference: 'pa-2026-7k3f9q', accessCode: 'K7M2-9QXA-R4TP-W8NB' }

describe('declareUploads  (POST /public/applications/uploads)', () => {
  const FILES = [{ name: 'My CV.pdf', kind: 'cv', mime_type: 'application/pdf', size_bytes: 1234 }]

  it('sends the files (a cv among them) and the CAPTCHA token with the key, and no access token', async () => {
    const { api, calls } = setup([ok({ application_id: APPLICATION_ID, expires_in_seconds: 7200, files: [TICKET] })])
    const result = await api.declareUploads(FILES, 'turnstile', KEY)

    const [c] = calls
    assert.equal(c.url, 'https://api.example.test/api/v1/public/applications/uploads')
    assert.deepEqual(JSON.parse(c.body ?? ''), { captcha_token: 'turnstile', files: FILES })
    assert.equal(header(c, 'Idempotency-Key'), KEY)
    assert.equal(header(c, 'Authorization'), undefined)
    assert.equal(result.applicationId, APPLICATION_ID)
    assert.equal(result.tickets[0].kind, 'cv')
  })

  it('an answer without an application id, or with the wrong number of links, is INVALID_RESPONSE', async () => {
    for (const data of [{ files: [TICKET] }, { application_id: APPLICATION_ID, files: [] }]) {
      const { api } = setup([ok(data)])
      await assert.rejects(api.declareUploads(FILES, 't', KEY), (e: ApiError) => e.code === 'INVALID_RESPONSE')
    }
  })
})

describe('submit  (POST /public/applications)', () => {
  const body = () =>
    buildApplicationBody(
      {
        ...emptyApplicationForm(),
        fullName: 'Amaka Obi',
        email: 'amaka@example.com',
        phone: '+234 803 555 0142',
        country: 'ng',
        state: 'Lagos',
        educationLevel: 'bachelors',
        institution: 'University of Lagos',
        educationYear: '2019',
        qualification: 'law_graduate',
        experienceYears: '3',
        experienceSummary: 'Three years assisting at a community legal clinic.',
        availabilityType: 'volunteer',
        focusAreaIds: ['3f2b8c1e-9d4a-4f6b-8a2e-1c5d7e9f0a3b'],
        referees: [
          { fullName: 'Ife Bello', email: 'ife@example.com', phone: '', relationship: 'Former supervisor', organization: '' },
          { fullName: 'Tunde Ade', email: 'tunde@example.com', phone: '', relationship: 'Lecturer', organization: '' },
        ],
        truthful: true,
        confidentiality: true,
        conflictOfInterest: true,
        backgroundCheck: true,
        privacyAccepted: true,
      },
      { applicationId: APPLICATION_ID, files: [{ path: TICKET.path, kind: 'cv', original_name: 'My CV.pdf', mime_type: 'application/pdf', size_bytes: 1234 }] },
    )

  it('sends the application with the application id, the file paths unchanged and the CAPTCHA token', async () => {
    const { api, calls } = setup([ok(RECEIPT, 201)])
    const receipt = await api.submit(body(), 'turnstile-2', KEY)

    const [c] = calls
    assert.equal(c.url, 'https://api.example.test/api/v1/public/applications')
    const sent = JSON.parse(c.body ?? '')
    assert.equal(sent.application_id, APPLICATION_ID)
    assert.equal(sent.captcha_token, 'turnstile-2')
    assert.equal(sent.files[0].path, TICKET.path)
    assert.equal(sent.referees.length, 2)
    assert.equal(sent.declarations.truthful, true)
    assert.deepEqual(sent.consent, { version: '2026-12-v1', privacy_accepted: true })
    assert.equal(header(c, 'Idempotency-Key'), KEY)
    assert.equal(header(c, 'Authorization'), undefined)
    assert.deepEqual(receipt, { reference: 'PA-2026-7K3F9Q', accessCode: 'K7M2-9QXA-R4TP-W8NB', notice: 'Thank you.' })
  })

  it('409: an application for this email is already in progress, in the server\'s words', async () => {
    const { api } = setup([fail(409, 'CONFLICT', 'An application for this email is already being reviewed.')])
    await assert.rejects(api.submit(body(), 't', KEY), (e: ApiError) => e.kind === 'conflict' && /already being reviewed/.test(e.message))
  })

  it('400 field details come back so the page can put them on the fields', async () => {
    const { api } = setup([fail(400, 'VALIDATION_ERROR', 'Validation failed', [{ field: 'referees[1].email', message: 'Referees must be different people' }])])
    await assert.rejects(api.submit(body(), 't', KEY), (e: ApiError) => {
      assert.deepEqual(e.details, [{ field: 'referees[1].email', message: 'Referees must be different people' }])
      return true
    })
  })
})

describe('checkStatus  (POST /public/applications/status)', () => {
  it('posts the pair in the body and reads status, dates, note and can_withdraw', async () => {
    const { api, calls } = setup([
      ok({ reference: 'PA-2026-7K3F9Q', status: 'under_review', submitted_at: '2026-12-10T09:00:00.000Z', updated_at: '2026-12-11T10:00:00.000Z', message: null, can_withdraw: true }),
    ])
    const status = await api.checkStatus(FORM)
    assert.equal(calls[0].url, 'https://api.example.test/api/v1/public/applications/status')
    assert.deepEqual(JSON.parse(calls[0].body ?? ''), { reference: 'pa-2026-7k3f9q', access_code: 'K7M2-9QXA-R4TP-W8NB' })
    assert.equal(header(calls[0], 'Authorization'), undefined)
    assert.equal(header(calls[0], 'Idempotency-Key'), undefined)
    assert.equal(status.status, 'under_review')
    assert.equal(status.canWithdraw, true)
    assert.equal(status.message, null)
  })

  it('a missing can_withdraw is "no": the withdraw button is never offered on a guess', async () => {
    const { api } = setup([ok({ reference: 'PA-1', status: 'received', submitted_at: 'a', updated_at: 'b', message: null })])
    assert.equal((await api.checkStatus(FORM)).canWithdraw, false)
  })

  it('a decided application cannot be withdrawn', async () => {
    const { api } = setup([ok({ reference: 'PA-1', status: 'not_successful', submitted_at: 'a', updated_at: 'b', message: 'Thank you for applying.', can_withdraw: false })])
    const status = await api.checkStatus(FORM)
    assert.equal(status.canWithdraw, false)
    assert.equal(status.message, 'Thank you for applying.')
  })

  it('404 never says which of the two was wrong', async () => {
    const { api } = setup([fail(404, 'NOT_FOUND', 'No application matches that reference and access code.')])
    await assert.rejects(api.checkStatus(FORM), (e: ApiError) => e.message === 'No application matches that reference and access code.')
  })
})

describe('withdraw  (POST /public/applications/withdraw)', () => {
  it('posts the same pair, with no key (not one of the documented keyed POSTs) and no access token', async () => {
    const { api, calls } = setup([ok({ reference: 'PA-2026-7K3F9Q', status: 'withdrawn' })])
    const done = await api.withdraw(FORM)
    assert.equal(calls[0].url, 'https://api.example.test/api/v1/public/applications/withdraw')
    assert.equal(calls[0].method, 'POST')
    assert.deepEqual(JSON.parse(calls[0].body ?? ''), { reference: 'pa-2026-7k3f9q', access_code: 'K7M2-9QXA-R4TP-W8NB' })
    assert.equal(header(calls[0], 'Idempotency-Key'), undefined)
    assert.equal(header(calls[0], 'Authorization'), undefined)
    assert.deepEqual(done, { reference: 'PA-2026-7K3F9Q', status: 'withdrawn' })
  })

  it('is NOT retried after a lost answer (there is no key to make that safe)', async () => {
    const { api, calls } = setup([{ network: true }])
    await assert.rejects(api.withdraw(FORM), (e: ApiError) => e.kind === 'network')
    assert.equal(calls.length, 1)
  })

  it('409: already decided (or withdrawn), in the server\'s words', async () => {
    const { api } = setup([fail(409, 'CONFLICT', 'This application has already been decided, so it can no longer be withdrawn.')])
    await assert.rejects(api.withdraw(FORM), (e: ApiError) => e.kind === 'conflict' && /already been decided/.test(e.message))
  })

  it('404 and 429', async () => {
    const missing = setup([fail(404, 'NOT_FOUND', 'No application matches that reference and access code.')])
    await assert.rejects(missing.api.withdraw(FORM), (e: ApiError) => e.status === 404 && /reference and access code/.test(e.message))
    const limited = setup([fail(429, 'RATE_LIMIT_EXCEEDED', 'x', undefined, { 'Retry-After': '45' })])
    await assert.rejects(limited.api.withdraw(FORM), (e: ApiError) => e.kind === 'rate_limited' && /45 seconds/.test(e.message))
  })
})
