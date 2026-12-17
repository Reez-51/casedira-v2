/**
 * The public case-submission form (`/submit`): its fields, the limits the backend's OpenAPI document
 * gives them (`POST /public/submissions`) and the request body built from them. Pure (no React), so
 * it is unit-tested. The server validates the same rules; this saves a round trip and explains them.
 */
import { PRIVACY_NOTICE_VERSION } from './publicConsent.ts'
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

export const SUBMISSION_LIMITS = {
  nameMin: 2,
  nameMax: 255,
  placeMin: 2,
  placeMax: 100,
  titleMin: 5,
  titleMax: 200,
  descriptionMin: 20,
  descriptionMax: 10_000,
  otherPartiesMax: 2000,
  urgencyReasonMax: 1000,
  safetyDetailsMax: 2000,
  priorActionsMax: 2000,
  desiredOutcomeMax: 2000,
  peopleAffectedMin: 1,
  peopleAffectedMax: 1_000_000,
} as const

export const SUBMITTER_TYPES = [
  { value: 'individual', label: 'I am asking for myself' },
  { value: 'on_behalf_of_someone', label: 'I am asking for someone else' },
  { value: 'community_or_group', label: 'I am speaking for a community or group' },
  { value: 'organization', label: 'I am writing for an organization' },
] as const
export type SubmitterType = (typeof SUBMITTER_TYPES)[number]['value']

export const RELATIONSHIPS = [
  { value: 'self', label: 'It happened to me' },
  { value: 'family_member', label: 'A family member' },
  { value: 'friend', label: 'A friend' },
  { value: 'witness', label: 'I saw it happen' },
  { value: 'community_representative', label: 'I represent the community' },
  { value: 'organization_representative', label: 'I represent an organization' },
  { value: 'other', label: 'Something else' },
] as const
export type Relationship = (typeof RELATIONSHIPS)[number]['value']

export const CONTACT_METHODS = [
  { value: 'email', label: 'Email' },
  { value: 'phone_call', label: 'Phone call' },
  { value: 'sms', label: 'Text message (SMS)' },
  { value: 'whatsapp', label: 'WhatsApp' },
] as const
export type ContactMethod = (typeof CONTACT_METHODS)[number]['value']

const values = <T extends { value: string }>(options: readonly T[]) => options.map((o) => o.value) as T['value'][]

/** Does this kind of sender have to name the group or organization? ("Required when type is community_or_group or organization.") */
export const needsOrganization = (type: string) => type === 'community_or_group' || type === 'organization'

/** What the person types and ticks. Text is kept as typed; it is trimmed when the request is built. */
export interface SubmissionForm {
  submitterType: SubmitterType | ''
  organizationName: string
  name: string
  relationship: Relationship | ''
  email: string
  phone: string
  contactMethod: ContactMethod | ''
  language: string
  safeToLeaveMessage: boolean
  country: string
  state: string
  city: string

  title: string
  description: string
  /** A focus area id, or '' for "I am not sure". */
  focusAreaId: string
  incidentDate: string
  ongoing: boolean
  incidentCountry: string
  incidentState: string
  incidentCity: string
  otherParties: string
  isUrgent: boolean
  urgencyReason: string
  deadlineDate: string
  safetyConcern: boolean
  safetyDetails: string
  alreadyInCourt: boolean
  priorActions: string
  peopleAffected: string
  desiredOutcome: string

  acknowledgedNoAttorneyClient: boolean
  consentToContact: boolean
  /** The honeypot. Hidden from people; anything in it is refused by the server. */
  website: string
}

export function emptySubmissionForm(): SubmissionForm {
  return {
    submitterType: '',
    organizationName: '',
    name: '',
    relationship: '',
    email: '',
    phone: '',
    contactMethod: '',
    language: 'en',
    safeToLeaveMessage: false,
    country: '',
    state: '',
    city: '',
    title: '',
    description: '',
    focusAreaId: '',
    incidentDate: '',
    ongoing: false,
    incidentCountry: '',
    incidentState: '',
    incidentCity: '',
    otherParties: '',
    isUrgent: false,
    urgencyReason: '',
    deadlineDate: '',
    safetyConcern: false,
    safetyDetails: '',
    alreadyInCourt: false,
    priorActions: '',
    peopleAffected: '',
    desiredOutcome: '',
    acknowledgedNoAttorneyClient: false,
    consentToContact: false,
    website: '',
  }
}

/** Every field path the form shows an error on; a server detail for any other path goes to the banner. */
export const SUBMISSION_FIELD_PATHS: readonly string[] = [
  'submitter.type',
  'submitter.name',
  'submitter.organization_name',
  'submitter.relationship',
  'submitter.email',
  'submitter.phone',
  'submitter.preferred_contact_method',
  'submitter.preferred_language',
  'submitter.country',
  'submitter.state',
  'submitter.city',
  'matter.title',
  'matter.description',
  'matter.focus_area_id',
  'matter.incident.date',
  'matter.incident.country',
  'matter.incident.state',
  'matter.incident.city',
  'matter.other_parties',
  'matter.urgency_reason',
  'matter.deadline_date',
  'matter.safety_details',
  'matter.prior_actions',
  'matter.people_affected',
  'matter.desired_outcome',
  'consent.version',
  'consent.acknowledged_no_attorney_client',
  'consent.consent_to_contact',
]

const L = SUBMISSION_LIMITS

/**
 * What is wrong with the form, by field path (empty = it can be sent). `today` is the browser's
 * calendar date (`todayIso()`): the API never decides what "today" is for the person.
 */
export function validateSubmission(form: SubmissionForm, today: string): FieldErrors {
  const errors: FieldErrors = {}

  checkChoice(errors, 'submitter.type', form.submitterType, values(SUBMITTER_TYPES), 'Choose who is sending this.')
  if (needsOrganization(form.submitterType)) {
    checkText(errors, 'submitter.organization_name', form.organizationName, {
      what: 'the name of the group or organization',
      min: L.nameMin,
      max: L.nameMax,
    })
  }
  checkText(errors, 'submitter.name', form.name, { what: 'your full name', min: L.nameMin, max: L.nameMax })
  checkChoice(errors, 'submitter.relationship', form.relationship, values(RELATIONSHIPS), 'Choose how you are connected to what happened.')
  checkEmail(errors, 'submitter.email', form.email)
  checkPhone(errors, 'submitter.phone', form.phone)
  checkChoice(errors, 'submitter.preferred_contact_method', form.contactMethod, values(CONTACT_METHODS), 'Choose how we should contact you.')
  checkCountry(errors, 'submitter.country', form.country)
  checkText(errors, 'submitter.state', form.state, { what: 'your state or region', min: L.placeMin, max: L.placeMax })
  checkText(errors, 'submitter.city', form.city, { what: 'your city or community', min: L.placeMin, max: L.placeMax, optional: true })

  checkText(errors, 'matter.title', form.title, { what: 'a short title', min: L.titleMin, max: L.titleMax })
  checkText(errors, 'matter.description', form.description, {
    what: 'what happened',
    min: L.descriptionMin,
    max: L.descriptionMax,
  })

  checkCountry(errors, 'matter.incident.country', form.incidentCountry)
  checkText(errors, 'matter.incident.state', form.incidentState, { what: 'the state or region where it happened', min: L.placeMin, max: L.placeMax })
  checkText(errors, 'matter.incident.city', form.incidentCity, { what: 'the city or community', min: L.placeMin, max: L.placeMax, optional: true })
  if (form.incidentDate !== '') {
    if (!isRealDate(form.incidentDate)) errors['matter.incident.date'] = 'Enter a real date.'
    else if (form.incidentDate > today) errors['matter.incident.date'] = 'The date cannot be in the future.'
  }
  if (form.deadlineDate !== '') {
    if (!isRealDate(form.deadlineDate)) errors['matter.deadline_date'] = 'Enter a real date.'
    else if (form.deadlineDate < today) errors['matter.deadline_date'] = 'A deadline cannot be in the past.'
  }

  checkText(errors, 'matter.other_parties', form.otherParties, { what: 'the other people or organizations', max: L.otherPartiesMax, optional: true })
  if (form.isUrgent) checkText(errors, 'matter.urgency_reason', form.urgencyReason, { what: 'why it is urgent', max: L.urgencyReasonMax, optional: true })
  if (form.safetyConcern) checkText(errors, 'matter.safety_details', form.safetyDetails, { what: 'the safety details', max: L.safetyDetailsMax, optional: true })
  checkText(errors, 'matter.prior_actions', form.priorActions, { what: 'what was already done', max: L.priorActionsMax, optional: true })
  checkWholeNumber(errors, 'matter.people_affected', form.peopleAffected, {
    what: 'how many people are affected',
    min: L.peopleAffectedMin,
    max: L.peopleAffectedMax,
    optional: true,
  })
  checkText(errors, 'matter.desired_outcome', form.desiredOutcome, { what: 'the outcome you hope for', max: L.desiredOutcomeMax, optional: true })

  if (!form.acknowledgedNoAttorneyClient) {
    errors['consent.acknowledged_no_attorney_client'] = 'Tick this to confirm you understand.'
  }
  if (!form.consentToContact) errors['consent.consent_to_contact'] = 'Tick this so we may contact you about your submission.'

  return errors
}

/** One uploaded file, as `POST /public/submissions` wants it back (`path` exactly as the server gave it). */
export interface SubmissionFileBody {
  path: string
  kind: string
  original_name: string
  mime_type: string
  size_bytes: number
  duration_seconds?: number
}

export interface SubmissionBody {
  submission_id?: string
  website: string
  submitter: {
    type: string
    name: string
    organization_name?: string
    relationship: string
    email: string
    phone: string
    preferred_contact_method: string
    preferred_language: string
    safe_to_leave_message: boolean
    country: string
    state: string
    city?: string
  }
  matter: {
    title: string
    description: string
    focus_area_id: string | null
    incident: { date?: string; ongoing: boolean; country: string; state: string; city?: string }
    other_parties?: string
    is_urgent: boolean
    urgency_reason?: string
    deadline_date?: string
    safety_concern: boolean
    safety_details?: string
    already_in_court: boolean
    prior_actions?: string
    people_affected?: number
    desired_outcome?: string
  }
  consent: { version: string; acknowledged_no_attorney_client: true; consent_to_contact: true }
  files: SubmissionFileBody[]
}

/** Empty optional text is left out rather than sent as ''. */
const optional = (text: string) => {
  const value = text.trim()
  return value === '' ? undefined : value
}

/**
 * The request body for a form that passed `validateSubmission`. The CAPTCHA token is NOT in it: it is
 * different on every attempt, so it is added when the request is sent (and never part of the
 * idempotency fingerprint, which is this body).
 */
export function buildSubmissionBody(
  form: SubmissionForm,
  extras: { submissionId?: string; files?: SubmissionFileBody[] } = {},
): SubmissionBody {
  const peopleAffected = optional(form.peopleAffected)
  return {
    ...(extras.submissionId ? { submission_id: extras.submissionId } : {}),
    website: form.website,
    submitter: {
      type: form.submitterType,
      name: form.name.trim(),
      ...(needsOrganization(form.submitterType) ? { organization_name: form.organizationName.trim() } : {}),
      relationship: form.relationship,
      email: form.email.trim(),
      phone: form.phone.trim(),
      preferred_contact_method: form.contactMethod,
      preferred_language: form.language || 'en',
      safe_to_leave_message: form.safeToLeaveMessage,
      country: form.country.toUpperCase(),
      state: form.state.trim(),
      city: optional(form.city),
    },
    matter: {
      title: form.title.trim(),
      description: form.description.trim(),
      focus_area_id: form.focusAreaId || null,
      incident: {
        date: optional(form.incidentDate),
        ongoing: form.ongoing,
        country: form.incidentCountry.toUpperCase(),
        state: form.incidentState.trim(),
        city: optional(form.incidentCity),
      },
      other_parties: optional(form.otherParties),
      is_urgent: form.isUrgent,
      urgency_reason: form.isUrgent ? optional(form.urgencyReason) : undefined,
      deadline_date: optional(form.deadlineDate),
      safety_concern: form.safetyConcern,
      safety_details: form.safetyConcern ? optional(form.safetyDetails) : undefined,
      already_in_court: form.alreadyInCourt,
      prior_actions: optional(form.priorActions),
      people_affected: peopleAffected === undefined ? undefined : Number(peopleAffected),
      desired_outcome: optional(form.desiredOutcome),
    },
    consent: {
      version: PRIVACY_NOTICE_VERSION,
      acknowledged_no_attorney_client: true,
      consent_to_contact: true,
    },
    files: extras.files ?? [],
  }
}
