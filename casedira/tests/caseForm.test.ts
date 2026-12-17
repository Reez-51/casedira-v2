// Run with: npm test
// The case form rules: the limits, enums and required fields the OpenAPI document gives POST /cases,
// PATCH /cases/{id}, PUT /cases/{id}/assignments and POST /cases/{id}/notes, and the bodies they build.
import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  CASE_LIMITS,
  CASE_OUTCOMES,
  CASE_STATUSES,
  CLIENT_TYPES,
  CONTACT_METHODS,
  NOTE_KINDS,
  allowedMoves,
  apiValue,
  caseToFormValues,
  emptyCaseForm,
  formFieldErrors,
  isCalendarDate,
  labelOf,
  looksLikeEmail,
  looksLikePhone,
  noteKindName,
  validateAssignment,
  validateCaseEdit,
  validateNewCase,
  validateNote,
  validateStageChange,
  type CaseFormValues,
} from '../src/forms/case.ts'

const TODAY = '2026-12-17'
const AREA = '11111111-1111-4111-8111-111111111111'
const A = '3f2b8c1e-9d4a-4f6b-8a2e-1c5d7e9f0a3b'
const B = '7a1c2d3e-4f5a-4b6c-8d7e-9f0a1b2c3d4e'
const C = '22222222-2222-4222-8222-222222222222'

/** A form that passes every rule. */
const valid = (over: Partial<CaseFormValues> = {}): CaseFormValues => ({
  ...emptyCaseForm(),
  title: 'Evicted without notice',
  description: 'The landlord changed the locks while the family was away.',
  focus_area_id: AREA,
  client_name: 'Amina Yusuf',
  client_phone: '+234 803 555 0142',
  client_country: 'ng',
  client_state: 'Lagos',
  incident_country: 'NG',
  incident_state: 'Lagos',
  ...over,
})

describe('the documented options', () => {
  it('lists every enum value the API documents, and nothing else', () => {
    assert.deepEqual(CLIENT_TYPES.map((o) => o.value), ['individual', 'on_behalf_of_someone', 'community_or_group', 'organization'])
    assert.deepEqual(CONTACT_METHODS.map((o) => o.value), ['email', 'phone_call', 'sms', 'whatsapp'])
    assert.deepEqual(CASE_STATUSES.map((o) => o.value), ['open', 'on_hold', 'closed'])
    assert.deepEqual(CASE_OUTCOMES.map((o) => o.value), ['resolved', 'settled', 'withdrawn', 'referred_out', 'not_pursued', 'other'])
    assert.deepEqual(NOTE_KINDS.map((o) => o.value), ['note', 'client_contact', 'court', 'research', 'other'])
  })

  it('labels a value, and shows a readable version of one it does not know', () => {
    assert.equal(labelOf(CASE_STATUSES, 'on_hold'), 'On hold')
    assert.equal(labelOf(CASE_STATUSES, 'archived'), 'Archived')
    assert.equal(labelOf(CASE_STATUSES, null), '—')
    assert.equal(noteKindName('client_contact'), 'Client contact')
    assert.equal(noteKindName('court'), 'Court')
  })

  it('starts a new case with the documented defaults', () => {
    const f = emptyCaseForm()
    assert.equal(f.preferred_contact_method, 'phone_call')
    assert.equal(f.preferred_language, 'en')
    assert.equal(f.safe_to_leave_message, false)
    assert.equal(f.incident_ongoing, false)
    assert.equal(f.is_urgent, false)
    assert.equal(f.safety_concern, false)
    assert.equal(f.already_in_court, false)
  })
})

describe('small checks', () => {
  it('calendar dates must exist', () => {
    assert.equal(isCalendarDate('2026-12-17'), true)
    assert.equal(isCalendarDate('2024-02-29'), true)
    assert.equal(isCalendarDate('2026-02-29'), false)
    assert.equal(isCalendarDate('2026-13-01'), false)
    assert.equal(isCalendarDate('17/12/2026'), false)
    assert.equal(isCalendarDate(''), false)
  })

  it('an email looks like one; a phone has a + and 7 to 15 digits', () => {
    assert.equal(looksLikeEmail('amina@example.org'), true)
    assert.equal(looksLikeEmail('amina@example'), false)
    assert.equal(looksLikeEmail('amina example.org'), false)
    assert.equal(looksLikePhone('+234 803 555 0142'), true)
    assert.equal(looksLikePhone('+1 (242) 555-0100'), true)
    assert.equal(looksLikePhone('08035550142'), false) // no country code
    assert.equal(looksLikePhone('+23480'), false) // too short
    assert.equal(looksLikePhone('+1234567890123456'), false) // 16 digits
    assert.equal(looksLikePhone('+234 abc 555 0142'), false)
  })
})

describe('validateNewCase  (POST /cases)', () => {
  it('builds the body from a valid form: required fields, defaults, trimmed text, upper-case country', () => {
    const { errors, body } = validateNewCase(valid({ title: '  Evicted without notice  ' }), { today: TODAY })
    assert.deepEqual(errors, {})
    assert.deepEqual(body, {
      title: 'Evicted without notice',
      description: 'The landlord changed the locks while the family was away.',
      focus_area_id: AREA,
      client_type: 'individual',
      client_name: 'Amina Yusuf',
      client_phone: '+234 803 555 0142',
      preferred_contact_method: 'phone_call',
      preferred_language: 'en',
      safe_to_leave_message: false,
      client_country: 'NG',
      client_state: 'Lagos',
      incident_ongoing: false,
      incident_country: 'NG',
      incident_state: 'Lagos',
      is_urgent: false,
      safety_concern: false,
      already_in_court: false,
    })
  })

  it('leaves out optional fields that are empty, and sends the ones that are filled in', () => {
    const { body } = validateNewCase(
      valid({
        client_email: 'amina@example.org',
        client_city: 'Ikeja',
        incident_date: '2026-11-28',
        incident_city: ' Ikeja ',
        other_parties: 'The landlord',
        deadline_date: '2026-12-20',
        people_affected: '5',
        desired_outcome: 'To go home',
        is_urgent: true,
        urgency_reason: 'Sleeping outside',
        safety_concern: true,
        safety_details: 'Threatened',
        prior_actions: 'Police report',
      }),
      { today: TODAY },
    )
    assert.ok(body)
    assert.equal(body.client_email, 'amina@example.org')
    assert.equal(body.incident_city, 'Ikeja')
    assert.equal(body.people_affected, 5)
    assert.equal(body.deadline_date, '2026-12-20')
    assert.equal(body.is_urgent, true)
    assert.equal(body.safety_details, 'Threatened')
    assert.ok(!('organization_name' in body))
  })

  it('needs every required field', () => {
    const { errors, body } = validateNewCase(emptyCaseForm(), { today: TODAY })
    assert.equal(body, null)
    for (const field of ['title', 'description', 'focus_area_id', 'client_name', 'client_country', 'client_state', 'incident_country', 'incident_state']) {
      assert.ok(errors[field], `${field} should be required`)
    }
  })

  it('needs an email OR a phone number, and either one is enough', () => {
    const none = validateNewCase(valid({ client_phone: '', client_email: '' }), { today: TODAY })
    assert.equal(none.body, null)
    assert.ok(none.errors.client_email && none.errors.client_phone)

    assert.ok(validateNewCase(valid({ client_phone: '', client_email: 'a@b.org' }), { today: TODAY }).body)
    assert.ok(validateNewCase(valid({ client_phone: '+234 803 555 0142', client_email: '' }), { today: TODAY }).body)
  })

  it('a group or organisation client needs a name for it; an individual does not', () => {
    for (const client_type of ['community_or_group', 'organization']) {
      const r = validateNewCase(valid({ client_type }), { today: TODAY })
      assert.equal(r.body, null)
      assert.ok(r.errors.organization_name, client_type)
      const named = validateNewCase(valid({ client_type, organization_name: 'Ajegunle Tenants' }), { today: TODAY })
      assert.equal(named.body?.organization_name, 'Ajegunle Tenants')
    }
    assert.ok(validateNewCase(valid({ client_type: 'on_behalf_of_someone' }), { today: TODAY }).body)
  })

  it('does not send a leftover organisation name for a client who is not one', () => {
    const { body } = validateNewCase(valid({ client_type: 'individual', organization_name: 'Old name' }), { today: TODAY })
    assert.ok(body && !('organization_name' in body))
  })

  it('applies the documented length limits at the edges', () => {
    const edge = (field: keyof CaseFormValues, length: number) =>
      validateNewCase(valid({ [field]: 'x'.repeat(length) }), { today: TODAY }).errors[field]

    assert.ok(edge('title', CASE_LIMITS.titleMin - 1))
    assert.equal(edge('title', CASE_LIMITS.titleMin), undefined)
    assert.equal(edge('title', CASE_LIMITS.titleMax), undefined)
    assert.ok(edge('title', CASE_LIMITS.titleMax + 1))

    assert.ok(edge('description', CASE_LIMITS.descriptionMin - 1))
    assert.equal(edge('description', CASE_LIMITS.descriptionMin), undefined)
    assert.equal(edge('description', CASE_LIMITS.descriptionMax), undefined)
    assert.ok(edge('description', CASE_LIMITS.descriptionMax + 1))

    assert.ok(edge('client_name', 1))
    assert.equal(edge('client_name', 2), undefined)
    assert.equal(edge('client_name', CASE_LIMITS.nameMax), undefined)
    assert.ok(edge('client_name', CASE_LIMITS.nameMax + 1))

    assert.ok(edge('client_state', 1))
    assert.equal(edge('client_state', CASE_LIMITS.placeMax), undefined)
    assert.ok(edge('client_state', CASE_LIMITS.placeMax + 1))
    assert.ok(edge('incident_state', CASE_LIMITS.placeMax + 1))
    assert.ok(edge('client_city', 1)) // optional, but 2+ when given
    assert.equal(edge('client_city', 2), undefined)
    assert.ok(edge('incident_city', CASE_LIMITS.placeMax + 1))

    assert.equal(edge('other_parties', CASE_LIMITS.otherPartiesMax), undefined)
    assert.ok(edge('other_parties', CASE_LIMITS.otherPartiesMax + 1))
    assert.equal(edge('urgency_reason', CASE_LIMITS.urgencyReasonMax), undefined)
    assert.ok(edge('urgency_reason', CASE_LIMITS.urgencyReasonMax + 1))
    assert.ok(edge('safety_details', CASE_LIMITS.safetyDetailsMax + 1))
    assert.ok(edge('prior_actions', CASE_LIMITS.priorActionsMax + 1))
    assert.ok(edge('desired_outcome', CASE_LIMITS.desiredOutcomeMax + 1))
  })

  it('a title is judged after trimming, so spaces do not count', () => {
    assert.ok(validateNewCase(valid({ title: '   abc   ' }), { today: TODAY }).errors.title)
  })

  it('countries are two letters; the language is a code', () => {
    assert.ok(validateNewCase(valid({ client_country: 'NGA' }), { today: TODAY }).errors.client_country)
    assert.ok(validateNewCase(valid({ incident_country: '1' }), { today: TODAY }).errors.incident_country)
    assert.equal(validateNewCase(valid({ client_country: 'gh' }), { today: TODAY }).body?.client_country, 'GH')
    for (const ok of ['en', 'fr', 'yo', 'pt-BR', 'zh-Hans']) {
      assert.equal(validateNewCase(valid({ preferred_language: ok }), { today: TODAY }).errors.preferred_language, undefined, ok)
    }
    for (const bad of ['', 'e', 'english', 'en_US', 'en-']) {
      assert.ok(validateNewCase(valid({ preferred_language: bad }), { today: TODAY }).errors.preferred_language, bad)
    }
  })

  it('the incident date is a real date, not in the future; the deadline is any real date', () => {
    assert.equal(validateNewCase(valid({ incident_date: TODAY }), { today: TODAY }).errors.incident_date, undefined)
    assert.ok(validateNewCase(valid({ incident_date: '2026-12-18' }), { today: TODAY }).errors.incident_date)
    assert.ok(validateNewCase(valid({ incident_date: '2026-02-30' }), { today: TODAY }).errors.incident_date)
    assert.equal(validateNewCase(valid({ deadline_date: '2027-06-01' }), { today: TODAY }).errors.deadline_date, undefined)
    assert.ok(validateNewCase(valid({ deadline_date: 'soon' }), { today: TODAY }).errors.deadline_date)
  })

  it('people affected is a whole number from 1 to 1,000,000', () => {
    for (const n of ['1', '1000000', ' 7 ']) assert.equal(validateNewCase(valid({ people_affected: n }), { today: TODAY }).errors.people_affected, undefined, n)
    for (const n of ['0', '1000001', '2.5', '-3', 'many']) assert.ok(validateNewCase(valid({ people_affected: n }), { today: TODAY }).errors.people_affected, n)
  })

  it('the focus area is a real id, the enums are the documented ones', () => {
    assert.ok(validateNewCase(valid({ focus_area_id: 'land' }), { today: TODAY }).errors.focus_area_id)
    assert.ok(validateNewCase(valid({ client_type: 'robot' }), { today: TODAY }).errors.client_type)
    assert.ok(validateNewCase(valid({ preferred_contact_method: 'fax' }), { today: TODAY }).errors.preferred_contact_method)
  })

  it('a bad email or phone is named', () => {
    assert.ok(validateNewCase(valid({ client_email: 'nope' }), { today: TODAY }).errors.client_email)
    assert.ok(validateNewCase(valid({ client_phone: '08035550142' }), { today: TODAY }).errors.client_phone)
  })

  it('never sends fields the API sets itself (reference, creator, status)', () => {
    const { body } = validateNewCase(valid(), { today: TODAY })
    assert.ok(body)
    for (const key of ['reference', 'status', 'created_by', 'outcome', 'id']) assert.ok(!(key in body), key)
  })
})

describe('validateCaseEdit  (PATCH /cases/{id})', () => {
  const existing = () =>
    caseToFormValues({
      title: 'Evicted without notice',
      description: 'The landlord changed the locks while the family was away.',
      focus_area: { id: AREA },
      client_type: 'individual',
      client_name: 'Amina Yusuf',
      organization_name: null,
      client_email: 'amina@example.org',
      client_phone: '+2348035550142',
      preferred_contact_method: 'whatsapp',
      preferred_language: 'en',
      safe_to_leave_message: false,
      client_country: 'NG',
      client_state: 'Lagos',
      client_city: null,
      incident_date: '2026-11-28',
      incident_ongoing: true,
      incident_country: 'NG',
      incident_state: 'Lagos',
      incident_city: 'Ikeja',
      other_parties: 'The landlord',
      is_urgent: true,
      urgency_reason: 'Sleeping outside',
      deadline_date: '2026-12-20',
      safety_concern: false,
      safety_details: null,
      already_in_court: false,
      prior_actions: null,
      people_affected: 5,
      desired_outcome: 'To go home',
    })

  it('starts from the case as it is, with nothing changed', () => {
    const initial = existing()
    const r = validateCaseEdit(initial, { ...initial }, { today: TODAY })
    assert.deepEqual(r.changed, [])
    assert.deepEqual(r.body, {})
    assert.equal(initial.people_affected, '5')
    assert.equal(initial.client_city, '')
  })

  it('sends only what changed', () => {
    const initial = existing()
    const r = validateCaseEdit(initial, { ...initial, title: '  A clearer title ', is_urgent: false }, { today: TODAY })
    assert.deepEqual(r.errors, {})
    assert.deepEqual(r.changed, ['title', 'is_urgent'])
    assert.deepEqual(r.body, { title: 'A clearer title', is_urgent: false })
  })

  it('clears an optional field with null, and a number field too', () => {
    const initial = existing()
    const r = validateCaseEdit(initial, { ...initial, incident_city: '', other_parties: '   ', people_affected: '', deadline_date: '' }, { today: TODAY })
    assert.deepEqual(r.body, { incident_city: null, other_parties: null, people_affected: null, deadline_date: null })
  })

  it('does not let a required field be emptied', () => {
    const initial = existing()
    const r = validateCaseEdit(initial, { ...initial, title: '', client_state: '' }, { today: TODAY })
    assert.equal(r.body, null)
    assert.ok(r.errors.title && r.errors.client_state)
  })

  it('only checks what changed: an old value that breaks a rule does not block another change', () => {
    const initial = { ...existing(), client_name: 'A', incident_date: '2030-01-01' } // accepted long ago, would fail today
    const r = validateCaseEdit(initial, { ...initial, title: 'A better title' }, { today: TODAY })
    assert.deepEqual(r.errors, {})
    assert.deepEqual(r.body, { title: 'A better title' })
    // ...but touching that field checks it
    const touched = validateCaseEdit(initial, { ...initial, client_name: 'B' }, { today: TODAY })
    assert.ok(touched.errors.client_name)
  })

  it('"the client\'s email or phone cannot both be cleared"', () => {
    const initial = existing()
    const both = validateCaseEdit(initial, { ...initial, client_email: '', client_phone: '' }, { today: TODAY })
    assert.equal(both.body, null)
    assert.ok(both.errors.client_email && both.errors.client_phone)

    const one = validateCaseEdit(initial, { ...initial, client_email: '' }, { today: TODAY })
    assert.deepEqual(one.body, { client_email: null })
  })

  it('moving to a group or organisation client needs its name', () => {
    const initial = existing()
    const r = validateCaseEdit(initial, { ...initial, client_type: 'organization' }, { today: TODAY })
    assert.equal(r.body, null)
    assert.ok(r.errors.organization_name)
    const named = validateCaseEdit(initial, { ...initial, client_type: 'organization', organization_name: 'Ajegunle Tenants' }, { today: TODAY })
    assert.deepEqual(named.body, { client_type: 'organization', organization_name: 'Ajegunle Tenants' })
  })

  it('sends a changed focus area id, and the safety fields', () => {
    const initial = existing()
    const other = '99999999-9999-4999-8999-999999999999'
    const r = validateCaseEdit(initial, { ...initial, focus_area_id: other, safety_concern: true, safety_details: 'At risk' }, { today: TODAY })
    assert.deepEqual(r.body, { focus_area_id: other, safety_concern: true, safety_details: 'At risk' })
  })

  it('apiValue trims, upper-cases countries and turns empty optionals into null', () => {
    const f = valid({ client_country: ' ng ', client_city: '  ', people_affected: ' 12 ' })
    assert.equal(apiValue('client_country', f), 'NG')
    assert.equal(apiValue('client_city', f), null)
    assert.equal(apiValue('people_affected', f), 12)
    assert.equal(apiValue('is_urgent', f), false)
  })
})

describe('the stage', () => {
  it('open and on hold go to each other, either can be closed, a closed case can only be reopened', () => {
    assert.deepEqual(allowedMoves('open'), ['on_hold', 'closed'])
    assert.deepEqual(allowedMoves('on_hold'), ['open', 'closed'])
    assert.deepEqual(allowedMoves('closed'), ['open'])
    assert.deepEqual(allowedMoves('archived'), [])
  })

  it('closing needs an outcome in the same request', () => {
    const none = validateStageChange('open', { status: 'closed', outcome: '', closingNotes: '' })
    assert.equal(none.body, null)
    assert.ok(none.errors.outcome)

    const bad = validateStageChange('open', { status: 'closed', outcome: 'victory', closingNotes: '' })
    assert.ok(bad.errors.outcome)

    const ok = validateStageChange('on_hold', { status: 'closed', outcome: 'settled', closingNotes: '  Agreed in writing.  ' })
    assert.deepEqual(ok.body, { status: 'closed', outcome: 'settled', closing_notes: 'Agreed in writing.' })
  })

  it('leaves the closing notes out when empty, and limits them to 5000 characters', () => {
    assert.deepEqual(validateStageChange('open', { status: 'closed', outcome: 'resolved', closingNotes: '' }).body, { status: 'closed', outcome: 'resolved' })
    assert.equal(validateStageChange('open', { status: 'closed', outcome: 'resolved', closingNotes: 'x'.repeat(5000) }).errors.closing_notes, undefined)
    assert.ok(validateStageChange('open', { status: 'closed', outcome: 'resolved', closingNotes: 'x'.repeat(5001) }).errors.closing_notes)
  })

  it('reopening and holding send the status alone (reopening clears the outcome on the server)', () => {
    assert.deepEqual(validateStageChange('closed', { status: 'open', outcome: 'resolved', closingNotes: 'ignored' }).body, { status: 'open' })
    assert.deepEqual(validateStageChange('open', { status: 'on_hold', outcome: '', closingNotes: '' }).body, { status: 'on_hold' })
  })

  it('refuses a move the rules do not allow, before the server has to', () => {
    assert.ok(validateStageChange('closed', { status: 'on_hold', outcome: '', closingNotes: '' }).errors.status)
    assert.ok(validateStageChange('open', { status: 'open', outcome: '', closingNotes: '' }).errors.status)
    assert.ok(validateStageChange('open', { status: '', outcome: '', closingNotes: '' }).errors.status)
  })
})

describe('validateAssignment  (PUT /cases/{id}/assignments)', () => {
  const same = { leadId: A, supportIds: [B] }

  it('always sends both keys; no lead is null and no supporters is []', () => {
    const r = validateAssignment({ leadId: A, supportIds: [] }, { leadId: '', supportIds: [] })
    assert.deepEqual(r.body, { lead_id: null, support_ids: [] })
    assert.equal(r.changed, true)
  })

  it('knows when nothing changed, whatever the order of the supporters', () => {
    assert.equal(validateAssignment(same, { leadId: A, supportIds: [B] }).changed, false)
    assert.equal(validateAssignment({ leadId: '', supportIds: [B, C] }, { leadId: '', supportIds: [C, B] }).changed, false)
    assert.equal(validateAssignment(same, { leadId: A, supportIds: [B, C] }).changed, true)
    assert.equal(validateAssignment(same, { leadId: B, supportIds: [A] }).changed, true)
  })

  it('a lead is not also a supporter, and a person listed twice counts once', () => {
    const r = validateAssignment({ leadId: '', supportIds: [] }, { leadId: A, supportIds: [A, B, B] })
    assert.deepEqual(r.body, { lead_id: A, support_ids: [B] })
  })

  it('allows at most 10 supporting paralegals', () => {
    const ten = Array.from({ length: 10 }, (_, i) => `00000000-0000-4000-8000-${String(i).padStart(12, '0')}`)
    assert.ok(validateAssignment({ leadId: '', supportIds: [] }, { leadId: '', supportIds: ten }).body)
    const eleven = [...ten, C]
    const r = validateAssignment({ leadId: '', supportIds: [] }, { leadId: '', supportIds: eleven })
    assert.equal(r.body, null)
    assert.ok(r.errors.support_ids)
  })

  it('only ids can be sent', () => {
    assert.ok(validateAssignment(same, { leadId: 'Ngozi', supportIds: [] }).errors.lead_id)
    assert.ok(validateAssignment(same, { leadId: '', supportIds: ['Tunde'] }).errors.support_ids)
  })
})

describe('validateNote  (POST /cases/{id}/notes)', () => {
  const NOW = Date.parse('2026-12-17T12:00:00.000Z')

  it('needs some text, and sends the kind and the trimmed body', () => {
    assert.ok(validateNote({ kind: 'note', body: '   ', occurredAt: '' }, { now: NOW }).errors.body)
    assert.deepEqual(validateNote({ kind: 'court', body: '  Hearing adjourned.  ', occurredAt: '' }, { now: NOW }).body, {
      kind: 'court',
      body: 'Hearing adjourned.',
    })
  })

  it('keeps the line breaks inside the text', () => {
    assert.equal(validateNote({ kind: 'note', body: 'one\ntwo', occurredAt: '' }, { now: NOW }).body?.body, 'one\ntwo')
  })

  it('allows 10,000 characters and not 10,001', () => {
    assert.equal(validateNote({ kind: 'note', body: 'x'.repeat(CASE_LIMITS.noteBodyMax), occurredAt: '' }, { now: NOW }).errors.body, undefined)
    assert.ok(validateNote({ kind: 'note', body: 'x'.repeat(CASE_LIMITS.noteBodyMax + 1), occurredAt: '' }, { now: NOW }).errors.body)
  })

  it('only the five documented kinds', () => {
    for (const o of NOTE_KINDS) assert.ok(validateNote({ kind: o.value, body: 'x', occurredAt: '' }, { now: NOW }).body)
    assert.ok(validateNote({ kind: 'gossip', body: 'x', occurredAt: '' }, { now: NOW }).errors.kind)
  })

  it('"when it happened" becomes an ISO timestamp, and may be at most a day ahead', () => {
    const past = validateNote({ kind: 'note', body: 'x', occurredAt: '2026-12-10T10:30' }, { now: NOW })
    assert.equal(past.body?.occurred_at, new Date('2026-12-10T10:30').toISOString())

    const inHours = new Date(NOW + 3 * 3600 * 1000)
    const local = (d: Date) =>
      `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}T${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
    assert.ok(validateNote({ kind: 'note', body: 'x', occurredAt: local(inHours) }, { now: NOW }).body)

    const nextWeek = new Date(NOW + 7 * 24 * 3600 * 1000)
    assert.ok(validateNote({ kind: 'note', body: 'x', occurredAt: local(nextWeek) }, { now: NOW }).errors.occurred_at)
    assert.ok(validateNote({ kind: 'note', body: 'x', occurredAt: 'yesterday' }, { now: NOW }).errors.occurred_at)
  })

  it('leaves occurred_at out when it is empty (the server uses now)', () => {
    assert.ok(!('occurred_at' in (validateNote({ kind: 'note', body: 'x', occurredAt: '' }, { now: NOW }).body ?? {})))
  })
})

describe('formFieldErrors', () => {
  it('folds a list item into the list: support_ids.3 is support_ids', () => {
    assert.deepEqual(formFieldErrors({ 'support_ids.3': 'Not an active paralegal', lead_id: 'Unknown' }), {
      support_ids: 'Not an active paralegal',
      lead_id: 'Unknown',
    })
  })
  it('keeps the first message per field', () => {
    assert.deepEqual(formFieldErrors({ 'support_ids.0': 'first', 'support_ids.1': 'second' }), { support_ids: 'first' })
  })
})
