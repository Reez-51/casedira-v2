// Run with: npm test
// The pure rules of the public forms: the case submission (`/submit`), the paralegal application
// (`/apply`), the status lookups and the shared field checks. Every limit asserted here is one the
// OpenAPI document gives (POST /public/submissions, /public/applications, .../status, .../withdraw).
import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  APPLICATION_FIELD_PATHS,
  allLanguages,
  availableFromRange,
  buildApplicationBody,
  emptyApplicationForm,
  parseOtherLanguages,
  validateApplication,
  type ApplicationForm,
} from '../src/forms/publicApplication.ts'
import { COUNTRY_CODES, LANGUAGES, countryOptions, isCountryCode, isLanguageCode } from '../src/forms/publicCountries.ts'
import { PRIVACY_NOTICE_VERSION } from '../src/forms/publicConsent.ts'
import { isRealDate, looksLikePhone, normalizeServerPath, splitServerErrors } from '../src/forms/publicFields.ts'
import { accessCodeCharacters, lookupBody, validateLookup } from '../src/forms/publicLookup.ts'
import {
  SUBMISSION_FIELD_PATHS,
  buildSubmissionBody,
  emptySubmissionForm,
  validateSubmission,
  type SubmissionForm,
} from '../src/forms/publicSubmission.ts'
import { statusSentence, statusTone } from '../src/pages/public/statusText.ts'

const TODAY = '2026-12-17'

const validSubmission = (): SubmissionForm => ({
  ...emptySubmissionForm(),
  submitterType: 'individual',
  name: 'Amaka Obi',
  relationship: 'self',
  email: 'amaka@example.com',
  phone: '+234 803 555 0142',
  contactMethod: 'sms',
  country: 'NG',
  state: 'Lagos',
  title: 'Unpaid wages',
  description: 'My employer has not paid me for three months.',
  incidentCountry: 'NG',
  incidentState: 'Lagos',
  acknowledgedNoAttorneyClient: true,
  consentToContact: true,
})

describe('shared field checks', () => {
  it('phone numbers need the country code', () => {
    assert.equal(looksLikePhone('+234 803 555 0142'), true)
    assert.equal(looksLikePhone('+1 (555) 010-9999'), true)
    assert.equal(looksLikePhone('0803 555 0142'), false)
    assert.equal(looksLikePhone('+12'), false)
    assert.equal(looksLikePhone('+1234567890123456'), false, 'more than 15 digits is not E.164')
    assert.equal(looksLikePhone('+234 call me'), false)
  })

  it('isRealDate refuses impossible calendar dates', () => {
    assert.equal(isRealDate('2026-12-17'), true)
    assert.equal(isRealDate('2028-02-29'), true)
    assert.equal(isRealDate('2026-02-29'), false)
    assert.equal(isRealDate('2026-13-01'), false)
    assert.equal(isRealDate('17/12/2026'), false)
  })

  it('server field names: arrays are written referees.0.email whether the server says [0] or .0', () => {
    assert.equal(normalizeServerPath('referees[1].email'), 'referees.1.email')
    assert.equal(normalizeServerPath('submitter.email'), 'submitter.email')
  })

  it('splitServerErrors puts known fields on the form and keeps the rest for the banner', () => {
    const { placed, other } = splitServerErrors(
      { 'submitter.email': 'Bad email', 'referees[0].email': 'Same person', captcha_token: 'CAPTCHA failed', website: 'Refused' },
      [...SUBMISSION_FIELD_PATHS, ...APPLICATION_FIELD_PATHS],
    )
    assert.deepEqual(placed, { 'submitter.email': 'Bad email', 'referees.0.email': 'Same person' })
    assert.deepEqual(other.sort(), ['CAPTCHA failed', 'Refused'])
  })

  it('the country list is real two-letter codes with names, A to Z', () => {
    assert.ok(COUNTRY_CODES.every((code) => /^[A-Z]{2}$/.test(code)))
    assert.equal(new Set(COUNTRY_CODES).size, COUNTRY_CODES.length, 'no repeats')
    for (const code of ['NG', 'GH', 'KE', 'ZA', 'GB', 'US', 'FR']) assert.ok(isCountryCode(code), code)
    assert.equal(isCountryCode('ng'), true, 'any letter case')
    assert.equal(isCountryCode('XX'), false)
    const options = countryOptions()
    assert.equal(options.find((o) => o.code === 'NG')?.name, 'Nigeria')
    const names = options.map((o) => o.name)
    assert.deepEqual(names, [...names].sort((a, b) => a.localeCompare(b, 'en')))
  })

  it('language codes follow the documented pattern, and every offered language fits it', () => {
    for (const ok of ['en', 'fr', 'yo', 'pcm', 'en-GB', 'zh-Hant']) assert.equal(isLanguageCode(ok), true, ok)
    for (const bad of ['e', 'english', 'en_GB', '', 'en-', '12']) assert.equal(isLanguageCode(bad), false, bad)
    assert.ok(LANGUAGES.every((l) => isLanguageCode(l.code)))
    assert.ok(LANGUAGES.some((l) => l.code === 'en') && LANGUAGES.some((l) => l.code === 'yo'))
  })
})

describe('the case submission form', () => {
  it('a filled-in form has no problems', () => {
    assert.deepEqual(validateSubmission(validSubmission(), TODAY), {})
  })

  it('an empty form names every required question and none of the optional ones', () => {
    const errors = validateSubmission(emptySubmissionForm(), TODAY)
    assert.deepEqual(Object.keys(errors).sort(), [
      'consent.acknowledged_no_attorney_client',
      'consent.consent_to_contact',
      'matter.description',
      'matter.incident.country',
      'matter.incident.state',
      'matter.title',
      'submitter.country',
      'submitter.email',
      'submitter.name',
      'submitter.phone',
      'submitter.preferred_contact_method',
      'submitter.relationship',
      'submitter.state',
      'submitter.type',
    ])
  })

  it('both consent boxes must be ticked (the API requires `true`)', () => {
    const errors = validateSubmission({ ...validSubmission(), acknowledgedNoAttorneyClient: false, consentToContact: false }, TODAY)
    assert.ok(errors['consent.acknowledged_no_attorney_client'])
    assert.ok(errors['consent.consent_to_contact'])
  })

  it('the documented lengths: title 5-200, description 20-10000, names 2-255, places 2-100', () => {
    const f = validSubmission()
    assert.ok(validateSubmission({ ...f, title: 'abcd' }, TODAY)['matter.title'])
    assert.equal(validateSubmission({ ...f, title: 'abcde' }, TODAY)['matter.title'], undefined)
    assert.ok(validateSubmission({ ...f, title: 'x'.repeat(201) }, TODAY)['matter.title'])
    assert.ok(validateSubmission({ ...f, description: 'x'.repeat(19) }, TODAY)['matter.description'])
    assert.equal(validateSubmission({ ...f, description: 'x'.repeat(20) }, TODAY)['matter.description'], undefined)
    assert.ok(validateSubmission({ ...f, description: 'x'.repeat(10_001) }, TODAY)['matter.description'])
    assert.ok(validateSubmission({ ...f, name: 'A' }, TODAY)['submitter.name'])
    assert.ok(validateSubmission({ ...f, state: 'L' }, TODAY)['submitter.state'])
    assert.ok(validateSubmission({ ...f, city: 'x' }, TODAY)['submitter.city'], 'an optional city still needs 2 characters when given')
    assert.equal(validateSubmission({ ...f, city: '' }, TODAY)['submitter.city'], undefined)
  })

  it('a group or organization must be named; an individual need not', () => {
    const f = validSubmission()
    assert.equal(validateSubmission(f, TODAY)['submitter.organization_name'], undefined)
    assert.ok(validateSubmission({ ...f, submitterType: 'organization' }, TODAY)['submitter.organization_name'])
    assert.ok(validateSubmission({ ...f, submitterType: 'community_or_group', organizationName: 'A' }, TODAY)['submitter.organization_name'])
    assert.equal(validateSubmission({ ...f, submitterType: 'organization', organizationName: 'Legal Aid Club' }, TODAY)['submitter.organization_name'], undefined)
  })

  it('the incident date cannot be in the future; a deadline cannot be in the past', () => {
    const f = validSubmission()
    assert.equal(validateSubmission({ ...f, incidentDate: TODAY }, TODAY)['matter.incident.date'], undefined)
    assert.ok(validateSubmission({ ...f, incidentDate: '2026-12-18' }, TODAY)['matter.incident.date'])
    assert.equal(validateSubmission({ ...f, deadlineDate: TODAY }, TODAY)['matter.deadline_date'], undefined)
    assert.ok(validateSubmission({ ...f, deadlineDate: '2026-12-16' }, TODAY)['matter.deadline_date'])
    assert.ok(validateSubmission({ ...f, deadlineDate: '2026-02-30' }, TODAY)['matter.deadline_date'])
  })

  it('people affected is a whole number from 1 to 1,000,000 (and optional)', () => {
    const f = validSubmission()
    assert.equal(validateSubmission({ ...f, peopleAffected: '' }, TODAY)['matter.people_affected'], undefined)
    assert.equal(validateSubmission({ ...f, peopleAffected: '1000000' }, TODAY)['matter.people_affected'], undefined)
    for (const bad of ['0', '1000001', '2.5', 'many', '-3']) {
      assert.ok(validateSubmission({ ...f, peopleAffected: bad }, TODAY)['matter.people_affected'], bad)
    }
  })

  it('the follow-up texts are only checked while their box is ticked', () => {
    const f = { ...validSubmission(), urgencyReason: 'x'.repeat(1001), safetyDetails: 'x'.repeat(2001) }
    assert.equal(validateSubmission(f, TODAY)['matter.urgency_reason'], undefined)
    assert.equal(validateSubmission(f, TODAY)['matter.safety_details'], undefined)
    assert.ok(validateSubmission({ ...f, isUrgent: true }, TODAY)['matter.urgency_reason'])
    assert.ok(validateSubmission({ ...f, safetyConcern: true }, TODAY)['matter.safety_details'])
  })

  it('builds the documented body: trimmed, upper-case country, optional text left out, files as given', () => {
    const files = [{ path: 'id/photo.jpg', kind: 'image', original_name: 'photo.jpg', mime_type: 'image/jpeg', size_bytes: 5 }]
    const body = buildSubmissionBody(
      { ...validSubmission(), name: '  Amaka Obi ', country: 'ng', incidentCountry: 'gh', city: '', focusAreaId: '', isUrgent: true, urgencyReason: ' now ', peopleAffected: ' 3 ' },
      { submissionId: '5f6a7b8c-9d0e-4f1a-8b2c-3d4e5f6a7b8c', files },
    )
    const json = JSON.parse(JSON.stringify(body))
    assert.equal(json.submission_id, '5f6a7b8c-9d0e-4f1a-8b2c-3d4e5f6a7b8c')
    assert.equal(json.website, '', 'the honeypot is sent empty')
    assert.equal(json.submitter.name, 'Amaka Obi')
    assert.equal(json.submitter.country, 'NG')
    assert.equal('city' in json.submitter, false)
    assert.equal(json.submitter.preferred_language, 'en')
    assert.equal(json.submitter.safe_to_leave_message, false)
    assert.equal(json.matter.incident.country, 'GH')
    assert.equal(json.matter.focus_area_id, null, '"not sure" is null')
    assert.equal(json.matter.urgency_reason, 'now')
    assert.equal(json.matter.people_affected, 3)
    assert.deepEqual(json.consent, { version: PRIVACY_NOTICE_VERSION, acknowledged_no_attorney_client: true, consent_to_contact: true })
    assert.deepEqual(json.files, files)
    assert.equal('captcha_token' in json, false, 'the CAPTCHA token is added when the request is sent')
  })

  it('without files there is no submission_id and an empty list; a typed urgency reason is dropped when not urgent', () => {
    const json = JSON.parse(JSON.stringify(buildSubmissionBody({ ...validSubmission(), urgencyReason: 'leftover' })))
    assert.equal('submission_id' in json, false)
    assert.deepEqual(json.files, [])
    assert.equal('urgency_reason' in json.matter, false)
  })

  it('the same form always gives the same body (the idempotency fingerprint is stable)', () => {
    assert.equal(JSON.stringify(buildSubmissionBody(validSubmission())), JSON.stringify(buildSubmissionBody(validSubmission())))
  })

  it('every field the validator can flag is one the form lists (so no error is lost)', () => {
    for (const path of Object.keys(validateSubmission(emptySubmissionForm(), TODAY))) assert.ok(SUBMISSION_FIELD_PATHS.includes(path), path)
  })
})

const validApplication = (): ApplicationForm => ({
  ...emptyApplicationForm(),
  fullName: 'Amaka Obi',
  email: 'Amaka@Example.com',
  phone: '+234 803 555 0142',
  country: 'NG',
  state: 'Lagos',
  educationLevel: 'bachelors',
  institution: 'University of Lagos',
  educationYear: '2019',
  qualification: 'law_graduate',
  experienceYears: '3',
  experienceSummary: 'Three years assisting at a community legal clinic in Lagos.',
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
})

describe('the paralegal application form', () => {
  it('a filled-in form has no problems', () => {
    assert.deepEqual(validateApplication(validApplication(), TODAY), {})
  })

  it('an empty form flags every required question and offers English by default', () => {
    const empty = emptyApplicationForm()
    assert.deepEqual(empty.languages, ['en'])
    const errors = validateApplication(empty, TODAY)
    for (const path of ['applicant.full_name', 'applicant.email', 'applicant.phone', 'applicant.country', 'applicant.state', 'education.level', 'education.institution', 'education.year', 'legal.qualification', 'experience.years', 'experience.summary', 'availability.type', 'focus_area_ids', 'referees.0.full_name', 'referees.1.email', 'declarations.truthful', 'declarations.background_check', 'consent.privacy_accepted']) {
      assert.ok(errors[path], path)
    }
    assert.equal(errors['applicant.languages'], undefined)
    assert.equal(errors['applicant.city'], undefined)
    assert.equal(errors['availability.available_from'], undefined)
  })

  it('all four declarations and the privacy notice must be ticked', () => {
    const errors = validateApplication({ ...validApplication(), truthful: false, confidentiality: false, conflictOfInterest: false, backgroundCheck: false, privacyAccepted: false }, TODAY)
    for (const path of ['declarations.truthful', 'declarations.confidentiality', 'declarations.conflict_of_interest', 'declarations.background_check', 'consent.privacy_accepted']) assert.ok(errors[path], path)
  })

  it('languages: 1 to 10, ticked plus typed codes, no repeats, each a valid code', () => {
    assert.deepEqual(parseOtherLanguages('TW, ee;  sw tw'), ['tw', 'ee', 'sw'])
    assert.deepEqual(allLanguages({ languages: ['en', 'yo'], otherLanguages: 'yo, tw' }), ['en', 'yo', 'tw'])
    const f = validApplication()
    assert.ok(validateApplication({ ...f, languages: [] }, TODAY)['applicant.languages'])
    assert.ok(validateApplication({ ...f, otherLanguages: 'english' }, TODAY)['applicant.languages'])
    assert.equal(validateApplication({ ...f, languages: [], otherLanguages: 'tw' }, TODAY)['applicant.languages'], undefined)
    const eleven = ['en', 'fr', 'yo', 'ig', 'ha', 'pt', 'es', 'ar', 'sw', 'am', 'so']
    assert.ok(validateApplication({ ...f, languages: eleven }, TODAY)['applicant.languages'])
  })

  it('focus areas: 1 to 5', () => {
    const f = validApplication()
    assert.ok(validateApplication({ ...f, focusAreaIds: [] }, TODAY).focus_area_ids)
    assert.equal(validateApplication({ ...f, focusAreaIds: ['a', 'b', 'c', 'd', 'e'] }, TODAY).focus_area_ids, undefined)
    assert.ok(validateApplication({ ...f, focusAreaIds: ['a', 'b', 'c', 'd', 'e', 'f'] }, TODAY).focus_area_ids)
  })

  it('education year 1950-2100, experience 0-60 years, summary 20-5000 characters', () => {
    const f = validApplication()
    assert.ok(validateApplication({ ...f, educationYear: '1949' }, TODAY)['education.year'])
    assert.equal(validateApplication({ ...f, educationYear: '1950' }, TODAY)['education.year'], undefined)
    assert.ok(validateApplication({ ...f, educationYear: '2101' }, TODAY)['education.year'])
    assert.equal(validateApplication({ ...f, experienceYears: '0' }, TODAY)['experience.years'], undefined)
    assert.ok(validateApplication({ ...f, experienceYears: '61' }, TODAY)['experience.years'])
    assert.ok(validateApplication({ ...f, experienceSummary: 'x'.repeat(19) }, TODAY)['experience.summary'])
    assert.ok(validateApplication({ ...f, experienceSummary: 'x'.repeat(5001) }, TODAY)['experience.summary'])
  })

  it('available_from: from yesterday up to two years ahead', () => {
    assert.deepEqual(availableFromRange('2026-12-17'), { min: '2026-12-16', max: '2028-12-17' })
    assert.deepEqual(availableFromRange('2026-01-01'), { min: '2025-12-31', max: '2028-01-01' })
    const f = validApplication()
    assert.equal(validateApplication({ ...f, availableFrom: '2026-12-16' }, TODAY)['availability.available_from'], undefined)
    assert.ok(validateApplication({ ...f, availableFrom: '2026-12-15' }, TODAY)['availability.available_from'])
    assert.equal(validateApplication({ ...f, availableFrom: '2028-12-17' }, TODAY)['availability.available_from'], undefined)
    assert.ok(validateApplication({ ...f, availableFrom: '2028-12-18' }, TODAY)['availability.available_from'])
  })

  it('exactly two referees who are different people and neither is the applicant', () => {
    const f = validApplication()
    const same = validateApplication({ ...f, referees: [f.referees[0], { ...f.referees[1], email: 'IFE@example.com' }] }, TODAY)
    assert.match(same['referees.1.email']!, /different people/)
    const self = validateApplication({ ...f, referees: [{ ...f.referees[0], email: 'amaka@example.com' }, f.referees[1]] }, TODAY)
    assert.match(self['referees.0.email']!, /cannot be you/)
    assert.ok(validateApplication({ ...f, referees: [{ ...f.referees[0], relationship: 'x' }, f.referees[1]] }, TODAY)['referees.0.relationship'])
    assert.ok(validateApplication({ ...f, referees: [{ ...f.referees[0], phone: '0803' }, f.referees[1]] }, TODAY)['referees.0.phone'])
    assert.equal(validateApplication({ ...f, referees: [{ ...f.referees[0], phone: '', organization: '' }, f.referees[1]] }, TODAY)['referees.0.phone'], undefined)
  })

  it('builds the documented body: two referees, file paths unchanged, optional text left out', () => {
    const files = [{ path: 'app-id/cv.pdf', kind: 'cv', original_name: 'CV.pdf', mime_type: 'application/pdf', size_bytes: 10 }]
    const json = JSON.parse(JSON.stringify(buildApplicationBody({ ...validApplication(), country: 'ng', otherLanguages: 'tw', focusAreaIds: ['a', 'a', 'b'] }, { applicationId: 'app-id', files })))
    assert.equal(json.application_id, 'app-id')
    assert.deepEqual(json.applicant.languages, ['en', 'tw'])
    assert.equal(json.applicant.country, 'NG')
    assert.equal('city' in json.applicant, false)
    assert.deepEqual(json.education, { level: 'bachelors', institution: 'University of Lagos', year: 2019 })
    assert.deepEqual(json.legal, { qualification: 'law_graduate' })
    assert.equal(json.experience.years, 3)
    assert.deepEqual(json.availability, { type: 'volunteer' })
    assert.deepEqual(json.focus_area_ids, ['a', 'b'], 'no repeats (uniqueItems)')
    assert.equal(json.referees.length, 2)
    assert.equal('phone' in json.referees[0], false)
    assert.deepEqual(json.declarations, { truthful: true, confidentiality: true, conflict_of_interest: true, background_check: true })
    assert.deepEqual(json.consent, { version: PRIVACY_NOTICE_VERSION, privacy_accepted: true })
    assert.deepEqual(json.files, files)
    assert.equal('captcha_token' in json, false)
  })

  it('every field the validator can flag is one the form lists', () => {
    for (const path of Object.keys(validateApplication(emptyApplicationForm(), TODAY))) assert.ok(APPLICATION_FIELD_PATHS.includes(path), path)
  })
})

describe('the status lookup form (reference + access code)', () => {
  it('accepts the documented shapes in any case, with or without dashes and spaces', () => {
    assert.deepEqual(validateLookup({ reference: 'CD-2026-7K3F9Q', accessCode: 'K7M2-9QXA-R4TP-W8NB' }, 'submission'), {})
    assert.deepEqual(validateLookup({ reference: 'cd-2026-7k3f9q', accessCode: 'k7m2 9qxa r4tp w8nb' }, 'submission'), {})
    assert.deepEqual(validateLookup({ reference: 'PA-2026-7K3F9Q', accessCode: 'K7M29QXAR4TPW8NB' }, 'application'), {})
  })

  it('asks for what is missing, and for a code of 16 letters and numbers', () => {
    assert.ok(validateLookup({ reference: '', accessCode: '' }, 'submission').reference)
    assert.ok(validateLookup({ reference: '', accessCode: '' }, 'submission').access_code)
    assert.ok(validateLookup({ reference: 'CD-1', accessCode: 'K7M2-9QXA' }, 'submission').access_code)
    assert.ok(validateLookup({ reference: 'CD-1', accessCode: 'K7M2-9QXA-R4TP-W8N!' }, 'submission').access_code)
    assert.ok(validateLookup({ reference: 'CD-1', accessCode: `${'A'.repeat(39)}-B` }, 'submission').access_code)
  })

  it('an application reference starts with PA-', () => {
    assert.match(validateLookup({ reference: 'CD-2026-7K3F9Q', accessCode: 'K7M2-9QXA-R4TP-W8NB' }, 'application').reference!, /starts with PA-/)
    assert.equal(validateLookup({ reference: 'CD-2026-7K3F9Q', accessCode: 'K7M2-9QXA-R4TP-W8NB' }, 'submission').reference, undefined)
  })

  it('counts the code without its dashes and spaces, and sends it as typed (trimmed)', () => {
    assert.equal(accessCodeCharacters('K7M2-9QXA R4TP-W8NB'), 'K7M29QXAR4TPW8NB')
    assert.deepEqual(lookupBody({ reference: ' CD-1 ', accessCode: ' k7m2-9qxa ' }), { reference: 'CD-1', access_code: 'k7m2-9qxa' })
  })
})

describe('the status words', () => {
  it('say only what the status says, for every documented status', () => {
    for (const status of ['received', 'under_review', 'accepted', 'declined']) assert.ok(!statusSentence('submission', status).startsWith('Status:'), status)
    for (const status of ['received', 'under_review', 'accepted', 'not_successful', 'withdrawn']) assert.ok(!statusSentence('application', status).startsWith('Status:'), status)
    assert.equal(statusSentence('application', 'withdrawn'), 'This application was withdrawn.')
  })

  it('an unknown status is shown as its own name, not hidden', () => {
    assert.equal(statusSentence('submission', 'on_hold'), 'Status: On hold.')
    assert.equal(statusSentence('submission', 'withdrawn'), 'Status: Withdrawn.', 'a status of the other form is unknown here')
  })

  it('only "accepted" gets the positive tone', () => {
    assert.equal(statusTone('accepted'), 'ok')
    for (const s of ['received', 'under_review', 'declined', 'not_successful', 'withdrawn']) assert.equal(statusTone(s), '')
  })
})
