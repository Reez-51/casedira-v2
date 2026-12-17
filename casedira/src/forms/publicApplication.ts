/**
 * The public paralegal application (`/apply`): its fields, the limits the backend's OpenAPI document
 * gives them (`POST /public/applications`) and the request body built from them. Pure (no React), so
 * it is unit-tested. The server validates the same rules; this saves a round trip and explains them.
 */
import { PRIVACY_NOTICE_VERSION } from './publicConsent.ts'
import { LANGUAGE_CODE } from './publicCountries.ts'
import {
  checkChoice,
  checkCountry,
  checkEmail,
  checkPhone,
  checkText,
  checkWholeNumber,
  isRealDate,
  type FieldErrors,
} from './publicFields.ts'

export const APPLICATION_LIMITS = {
  nameMin: 2,
  nameMax: 255,
  placeMin: 2,
  placeMax: 100,
  languagesMax: 10,
  fieldOfStudyMin: 2,
  fieldOfStudyMax: 150,
  institutionMin: 2,
  institutionMax: 200,
  yearMin: 1950,
  yearMax: 2100,
  credentialsMax: 2000,
  experienceYearsMax: 60,
  summaryMin: 20,
  summaryMax: 5000,
  focusAreasMin: 1,
  focusAreasMax: 5,
  refereeRelationshipMin: 2,
  refereeRelationshipMax: 100,
  refereeOrganizationMin: 2,
  refereeOrganizationMax: 200,
  conflictDetailsMax: 2000,
} as const

export const EDUCATION_LEVELS = [
  { value: 'secondary', label: 'Secondary school' },
  { value: 'diploma', label: 'Diploma or certificate' },
  { value: 'bachelors', label: "Bachelor's degree" },
  { value: 'masters', label: "Master's degree" },
  { value: 'doctorate', label: 'Doctorate' },
  { value: 'other', label: 'Other' },
] as const
export type EducationLevel = (typeof EDUCATION_LEVELS)[number]['value']

export const QUALIFICATIONS = [
  { value: 'qualified_lawyer', label: 'Qualified lawyer' },
  { value: 'law_graduate', label: 'Law graduate' },
  { value: 'law_student', label: 'Law student' },
  { value: 'paralegal_certificate', label: 'Paralegal certificate' },
  { value: 'none', label: 'None of these' },
] as const
export type Qualification = (typeof QUALIFICATIONS)[number]['value']

export const AVAILABILITY_TYPES = [
  { value: 'full_time', label: 'Full time' },
  { value: 'part_time', label: 'Part time' },
  { value: 'volunteer', label: 'Volunteer' },
  { value: 'flexible', label: 'Flexible' },
] as const
export type AvailabilityType = (typeof AVAILABILITY_TYPES)[number]['value']

const values = <T extends { value: string }>(options: readonly T[]) => options.map((o) => o.value) as T['value'][]

export interface RefereeForm {
  fullName: string
  email: string
  phone: string
  relationship: string
  organization: string
}

export interface ApplicationForm {
  fullName: string
  email: string
  phone: string
  country: string
  state: string
  city: string
  /** Codes ticked in the list. */
  languages: string[]
  /** More language codes, typed by hand, separated by commas or spaces. */
  otherLanguages: string

  educationLevel: EducationLevel | ''
  educationField: string
  institution: string
  educationYear: string

  qualification: Qualification | ''
  credentials: string

  experienceYears: string
  experienceSummary: string

  availabilityType: AvailabilityType | ''
  availableFrom: string

  focusAreaIds: string[]
  /** Exactly two. */
  referees: [RefereeForm, RefereeForm]

  truthful: boolean
  confidentiality: boolean
  conflictOfInterest: boolean
  backgroundCheck: boolean
  conflictDetails: string
  privacyAccepted: boolean
  /** The honeypot. Hidden from people; anything in it is refused by the server. */
  website: string
}

const emptyReferee = (): RefereeForm => ({ fullName: '', email: '', phone: '', relationship: '', organization: '' })

export function emptyApplicationForm(): ApplicationForm {
  return {
    fullName: '',
    email: '',
    phone: '',
    country: '',
    state: '',
    city: '',
    languages: ['en'],
    otherLanguages: '',
    educationLevel: '',
    educationField: '',
    institution: '',
    educationYear: '',
    qualification: '',
    credentials: '',
    experienceYears: '',
    experienceSummary: '',
    availabilityType: '',
    availableFrom: '',
    focusAreaIds: [],
    referees: [emptyReferee(), emptyReferee()],
    truthful: false,
    confidentiality: false,
    conflictOfInterest: false,
    backgroundCheck: false,
    conflictDetails: '',
    privacyAccepted: false,
    website: '',
  }
}

/** Every field path the form shows an error on; a server detail for any other path goes to the banner. */
export const APPLICATION_FIELD_PATHS: readonly string[] = [
  'applicant.full_name',
  'applicant.email',
  'applicant.phone',
  'applicant.country',
  'applicant.state',
  'applicant.city',
  'applicant.languages',
  'education.level',
  'education.field',
  'education.institution',
  'education.year',
  'legal.qualification',
  'legal.credentials',
  'experience.years',
  'experience.summary',
  'availability.type',
  'availability.available_from',
  'focus_area_ids',
  ...[0, 1].flatMap((i) => ['full_name', 'email', 'phone', 'relationship', 'organization'].map((f) => `referees.${i}.${f}`)),
  'declarations.truthful',
  'declarations.confidentiality',
  'declarations.conflict_of_interest',
  'declarations.background_check',
  'declarations.conflict_details',
  'consent.privacy_accepted',
  'consent.version',
]

/** The other languages typed by hand, as codes: lower-case, no repeats, empty pieces dropped. */
export function parseOtherLanguages(text: string): string[] {
  const codes = text
    .split(/[\s,;]+/)
    .map((piece) => piece.trim().toLowerCase())
    .filter(Boolean)
  return [...new Set(codes)]
}

/** Every language of the application: the ticked ones, then the typed ones, without repeats. */
export function allLanguages(form: Pick<ApplicationForm, 'languages' | 'otherLanguages'>): string[] {
  return [...new Set([...form.languages, ...parseOtherLanguages(form.otherLanguages)])]
}

/** "From yesterday up to two years ahead" (the documented range of `available_from`), from the browser's today. */
export function availableFromRange(today: string): { min: string; max: string } {
  const [y, m, d] = today.split('-').map(Number)
  const iso = (date: Date) =>
    `${String(date.getFullYear()).padStart(4, '0')}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
  return { min: iso(new Date(y, m - 1, d - 1)), max: iso(new Date(y + 2, m - 1, d)) }
}

const L = APPLICATION_LIMITS

/** What is wrong with the form, by field path (empty = it can be sent). `today` is the browser's calendar date. */
export function validateApplication(form: ApplicationForm, today: string): FieldErrors {
  const errors: FieldErrors = {}

  checkText(errors, 'applicant.full_name', form.fullName, { what: 'your full name', min: L.nameMin, max: L.nameMax })
  checkEmail(errors, 'applicant.email', form.email)
  checkPhone(errors, 'applicant.phone', form.phone)
  checkCountry(errors, 'applicant.country', form.country)
  checkText(errors, 'applicant.state', form.state, { what: 'your state or region', min: L.placeMin, max: L.placeMax })
  checkText(errors, 'applicant.city', form.city, { what: 'your city or community', min: L.placeMin, max: L.placeMax, optional: true })

  const languages = allLanguages(form)
  if (languages.length === 0) errors['applicant.languages'] = 'Choose at least one language you speak.'
  else if (languages.length > L.languagesMax) errors['applicant.languages'] = `Choose at most ${L.languagesMax} languages.`
  else if (languages.some((code) => !LANGUAGE_CODE.test(code))) {
    errors['applicant.languages'] = 'Other languages must be codes of two or three letters, such as sw or pcm.'
  }

  checkChoice(errors, 'education.level', form.educationLevel, values(EDUCATION_LEVELS), 'Choose your highest level of education.')
  checkText(errors, 'education.field', form.educationField, {
    what: 'your field of study',
    min: L.fieldOfStudyMin,
    max: L.fieldOfStudyMax,
    optional: true,
  })
  checkText(errors, 'education.institution', form.institution, { what: 'the school or university', min: L.institutionMin, max: L.institutionMax })
  checkWholeNumber(errors, 'education.year', form.educationYear, { what: 'the year you finished (or will finish)', min: L.yearMin, max: L.yearMax })

  checkChoice(errors, 'legal.qualification', form.qualification, values(QUALIFICATIONS), 'Choose your legal qualification.')
  checkText(errors, 'legal.credentials', form.credentials, { what: 'your licence or certificate details', max: L.credentialsMax, optional: true })

  checkWholeNumber(errors, 'experience.years', form.experienceYears, { what: 'your years of experience', min: 0, max: L.experienceYearsMax })
  checkText(errors, 'experience.summary', form.experienceSummary, {
    what: 'a summary of your experience',
    min: L.summaryMin,
    max: L.summaryMax,
  })

  checkChoice(errors, 'availability.type', form.availabilityType, values(AVAILABILITY_TYPES), 'Choose how much time you can give.')
  if (form.availableFrom !== '') {
    const { min, max } = availableFromRange(today)
    if (!isRealDate(form.availableFrom)) errors['availability.available_from'] = 'Enter a real date.'
    else if (form.availableFrom < min) errors['availability.available_from'] = 'Choose today or a later date.'
    else if (form.availableFrom > max) errors['availability.available_from'] = 'Choose a date within the next two years.'
  }

  if (form.focusAreaIds.length < L.focusAreasMin) errors.focus_area_ids = 'Choose at least one area you want to work in.'
  else if (form.focusAreaIds.length > L.focusAreasMax) errors.focus_area_ids = `Choose at most ${L.focusAreasMax} areas.`

  const own = form.email.trim().toLowerCase()
  form.referees.forEach((referee, i) => {
    const at = (field: string) => `referees.${i}.${field}`
    checkText(errors, at('full_name'), referee.fullName, { what: "the referee's full name", min: L.nameMin, max: L.nameMax })
    const email = checkEmail(errors, at('email'), referee.email, "the referee's email address").toLowerCase()
    checkPhone(errors, at('phone'), referee.phone, true)
    checkText(errors, at('relationship'), referee.relationship, {
      what: 'how you know them',
      min: L.refereeRelationshipMin,
      max: L.refereeRelationshipMax,
    })
    checkText(errors, at('organization'), referee.organization, {
      what: 'their organization',
      min: L.refereeOrganizationMin,
      max: L.refereeOrganizationMax,
      optional: true,
    })
    if (email && !errors[at('email')]) {
      if (email === own) errors[at('email')] = 'A referee cannot be you. Use someone else.'
      else if (i === 1 && email === form.referees[0].email.trim().toLowerCase()) {
        errors[at('email')] = 'Your two referees must be different people.'
      }
    }
  })

  if (!form.truthful) errors['declarations.truthful'] = 'Tick this to confirm.'
  if (!form.confidentiality) errors['declarations.confidentiality'] = 'Tick this to confirm.'
  if (!form.conflictOfInterest) errors['declarations.conflict_of_interest'] = 'Tick this to confirm.'
  if (!form.backgroundCheck) errors['declarations.background_check'] = 'Tick this to confirm.'
  checkText(errors, 'declarations.conflict_details', form.conflictDetails, {
    what: 'the details',
    max: L.conflictDetailsMax,
    optional: true,
  })
  if (!form.privacyAccepted) errors['consent.privacy_accepted'] = 'Tick this to agree to the privacy notice.'

  return errors
}

/** The application file kinds the documented endpoint takes (exactly one is the CV). */
export const FILE_KIND_OPTIONS = [
  { value: 'cv', label: 'My CV' },
  { value: 'certificate', label: 'A certificate' },
  { value: 'other', label: 'Something else' },
] as const

/** One uploaded file, as `POST /public/applications` wants it back (`path` exactly as the server gave it). */
export interface ApplicationFileBody {
  path: string
  kind: string
  original_name: string
  mime_type: string
  size_bytes: number
}

export interface ApplicationBody {
  application_id: string
  website: string
  applicant: {
    full_name: string
    email: string
    phone: string
    country: string
    state: string
    city?: string
    languages: string[]
  }
  education: { level: string; field?: string; institution: string; year: number }
  legal: { qualification: string; credentials?: string }
  experience: { years: number; summary: string }
  availability: { type: string; available_from?: string }
  focus_area_ids: string[]
  referees: {
    full_name: string
    email: string
    phone?: string
    relationship: string
    organization?: string
  }[]
  declarations: {
    truthful: true
    confidentiality: true
    conflict_of_interest: true
    background_check: true
    conflict_details?: string
  }
  consent: { version: string; privacy_accepted: true }
  files: ApplicationFileBody[]
}

const optional = (text: string) => {
  const value = text.trim()
  return value === '' ? undefined : value
}

/**
 * The request body for a form that passed `validateApplication`. The CAPTCHA token is NOT in it (it is
 * different on every attempt: it is added when the request is sent, and is not part of the idempotency
 * fingerprint, which is this body).
 */
export function buildApplicationBody(
  form: ApplicationForm,
  extras: { applicationId: string; files: ApplicationFileBody[] },
): ApplicationBody {
  return {
    application_id: extras.applicationId,
    website: form.website,
    applicant: {
      full_name: form.fullName.trim(),
      email: form.email.trim(),
      phone: form.phone.trim(),
      country: form.country.toUpperCase(),
      state: form.state.trim(),
      city: optional(form.city),
      languages: allLanguages(form),
    },
    education: {
      level: form.educationLevel,
      field: optional(form.educationField),
      institution: form.institution.trim(),
      year: Number(form.educationYear.trim()),
    },
    legal: { qualification: form.qualification, credentials: optional(form.credentials) },
    experience: { years: Number(form.experienceYears.trim()), summary: form.experienceSummary.trim() },
    availability: { type: form.availabilityType, available_from: optional(form.availableFrom) },
    focus_area_ids: [...new Set(form.focusAreaIds)],
    referees: form.referees.map((referee) => ({
      full_name: referee.fullName.trim(),
      email: referee.email.trim(),
      phone: optional(referee.phone),
      relationship: referee.relationship.trim(),
      organization: optional(referee.organization),
    })),
    declarations: {
      truthful: true,
      confidentiality: true,
      conflict_of_interest: true,
      background_check: true,
      conflict_details: optional(form.conflictDetails),
    },
    consent: { version: PRIVACY_NOTICE_VERSION, privacy_accepted: true },
    files: extras.files,
  }
}
