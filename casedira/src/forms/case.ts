/**
 * What the case forms collect and the limits the backend's OpenAPI document gives them:
 *   POST  /cases                    open a case (new case form)
 *   PATCH /cases/{id}               change a case, or its stage (edit form, stage form)
 *   PUT   /cases/{id}/assignments   choose who works on it
 *   POST  /cases/{id}/notes         add a note
 *
 * Pure (no React, no DOM), so it is unit-tested. This is a convenience that saves a round trip: the
 * server validates the same rules, and its `400 VALIDATION_ERROR` details are shown on the fields when
 * it disagrees. Field names are the API's own, so the server's `details` and ours land on the same field.
 */

import { titleCase } from '../format.ts'

/* ------------------------------------------------------------------ limits and options */

export const CASE_LIMITS = {
  titleMin: 5,
  titleMax: 200,
  descriptionMin: 20,
  descriptionMax: 10_000,
  nameMin: 2,
  nameMax: 255,
  placeMin: 2,
  placeMax: 100,
  otherPartiesMax: 2000,
  urgencyReasonMax: 1000,
  safetyDetailsMax: 2000,
  priorActionsMax: 2000,
  desiredOutcomeMax: 2000,
  peopleMin: 1,
  peopleMax: 1_000_000,
  closingNotesMax: 5000,
  noteBodyMax: 10_000,
  supportMax: 10,
  /** `occurred_at` of a note "cannot be more than a day ahead". */
  noteAheadMs: 24 * 60 * 60 * 1000,
} as const

export interface Option {
  value: string
  label: string
}

export const CLIENT_TYPES: readonly Option[] = [
  { value: 'individual', label: 'An individual: the client themselves' },
  { value: 'on_behalf_of_someone', label: 'Someone acting on behalf of the client' },
  { value: 'community_or_group', label: 'A community or group' },
  { value: 'organization', label: 'An organisation' },
]

/** The client types that need an organisation or group name. */
export const ORGANISATION_CLIENT_TYPES: readonly string[] = ['community_or_group', 'organization']

export const CONTACT_METHODS: readonly Option[] = [
  { value: 'email', label: 'Email' },
  { value: 'phone_call', label: 'Phone call' },
  { value: 'sms', label: 'SMS' },
  { value: 'whatsapp', label: 'WhatsApp' },
]

export const CASE_STATUSES: readonly Option[] = [
  { value: 'open', label: 'Open' },
  { value: 'on_hold', label: 'On hold' },
  { value: 'closed', label: 'Closed' },
]

export const CASE_OUTCOMES: readonly Option[] = [
  { value: 'resolved', label: 'Resolved' },
  { value: 'settled', label: 'Settled' },
  { value: 'withdrawn', label: 'Withdrawn' },
  { value: 'referred_out', label: 'Referred out' },
  { value: 'not_pursued', label: 'Not pursued' },
  { value: 'other', label: 'Other' },
]

export const NOTE_KINDS: readonly Option[] = [
  { value: 'note', label: 'Note' },
  { value: 'client_contact', label: 'Client contact (a call or meeting)' },
  { value: 'court', label: 'Court' },
  { value: 'research', label: 'Research' },
  { value: 'other', label: 'Other' },
]

/** The label for an API value, or a readable version of it when the API sends one we do not know. */
export function labelOf(options: readonly Option[], value: string | null | undefined): string {
  if (!value) return '—'
  return options.find((o) => o.value === value)?.label ?? titleCase(value)
}

/** A shorter label for a note kind (the filter and the badge), without the explanation in brackets. */
export function noteKindName(value: string | null | undefined): string {
  if (value === 'client_contact') return 'Client contact'
  return labelOf(NOTE_KINDS, value)
}

/** Keyed by the API's own field names. */
export type FieldErrors = Partial<Record<string, string>>

export interface Checked<Body> {
  errors: FieldErrors
  /** The body to send; `null` while there are errors. */
  body: Body | null
}

/* ------------------------------------------------------------------ the case form */

/** The form's state: every control is a string or a boolean, whatever the API type is. */
export interface CaseFormValues {
  title: string
  description: string
  focus_area_id: string
  client_type: string
  client_name: string
  organization_name: string
  client_email: string
  client_phone: string
  preferred_contact_method: string
  preferred_language: string
  safe_to_leave_message: boolean
  client_country: string
  client_state: string
  client_city: string
  incident_date: string
  incident_ongoing: boolean
  incident_country: string
  incident_state: string
  incident_city: string
  other_parties: string
  is_urgent: boolean
  urgency_reason: string
  deadline_date: string
  safety_concern: boolean
  safety_details: string
  already_in_court: boolean
  prior_actions: string
  people_affected: string
  desired_outcome: string
}

type CaseFormKey = keyof CaseFormValues
export type CaseTextKey = { [K in CaseFormKey]: CaseFormValues[K] extends string ? K : never }[CaseFormKey]
export type CaseBoolKey = { [K in CaseFormKey]: CaseFormValues[K] extends boolean ? K : never }[CaseFormKey]

/** A blank new-case form, with the API's documented defaults (`phone_call`, `en`, nothing ticked). */
export function emptyCaseForm(): CaseFormValues {
  return {
    title: '',
    description: '',
    focus_area_id: '',
    client_type: 'individual',
    client_name: '',
    organization_name: '',
    client_email: '',
    client_phone: '',
    preferred_contact_method: 'phone_call',
    preferred_language: 'en',
    safe_to_leave_message: false,
    client_country: '',
    client_state: '',
    client_city: '',
    incident_date: '',
    incident_ongoing: false,
    incident_country: '',
    incident_state: '',
    incident_city: '',
    other_parties: '',
    is_urgent: false,
    urgency_reason: '',
    deadline_date: '',
    safety_concern: false,
    safety_details: '',
    already_in_court: false,
    prior_actions: '',
    people_affected: '',
    desired_outcome: '',
  }
}

/** What `caseToFormValues` reads: a case as the service returns it (it satisfies this as is). */
export interface CaseLike {
  title: string
  description: string
  focus_area: { id: string } | null
  client_type: string
  client_name: string
  organization_name: string | null
  client_email: string | null
  client_phone: string | null
  preferred_contact_method: string
  preferred_language: string
  safe_to_leave_message: boolean
  client_country: string
  client_state: string
  client_city: string | null
  incident_date: string | null
  incident_ongoing: boolean
  incident_country: string
  incident_state: string
  incident_city: string | null
  other_parties: string | null
  is_urgent: boolean
  urgency_reason: string | null
  deadline_date: string | null
  safety_concern: boolean
  safety_details: string | null
  already_in_court: boolean
  prior_actions: string | null
  people_affected: number | null
  desired_outcome: string | null
}

/** The edit form starts as the case is. */
export function caseToFormValues(c: CaseLike): CaseFormValues {
  return {
    title: c.title,
    description: c.description,
    focus_area_id: c.focus_area?.id ?? '',
    client_type: c.client_type,
    client_name: c.client_name,
    organization_name: c.organization_name ?? '',
    client_email: c.client_email ?? '',
    client_phone: c.client_phone ?? '',
    preferred_contact_method: c.preferred_contact_method,
    preferred_language: c.preferred_language,
    safe_to_leave_message: c.safe_to_leave_message,
    client_country: c.client_country,
    client_state: c.client_state,
    client_city: c.client_city ?? '',
    incident_date: c.incident_date ?? '',
    incident_ongoing: c.incident_ongoing,
    incident_country: c.incident_country,
    incident_state: c.incident_state,
    incident_city: c.incident_city ?? '',
    other_parties: c.other_parties ?? '',
    is_urgent: c.is_urgent,
    urgency_reason: c.urgency_reason ?? '',
    deadline_date: c.deadline_date ?? '',
    safety_concern: c.safety_concern,
    safety_details: c.safety_details ?? '',
    already_in_court: c.already_in_court,
    prior_actions: c.prior_actions ?? '',
    people_affected: c.people_affected === null ? '' : String(c.people_affected),
    desired_outcome: c.desired_outcome ?? '',
  }
}

/** The fields `POST /cases` requires, whatever else is sent. `organization_name` is required only for some client types. */
const REQUIRED_KEYS: readonly CaseFormKey[] = [
  'title',
  'description',
  'focus_area_id',
  'client_type',
  'client_name',
  'client_country',
  'client_state',
  'incident_country',
  'incident_state',
  // Not "required" by the schema (it has a default), but the form always sends them, so they cannot be blank.
  'preferred_contact_method',
  'preferred_language',
]

const BOOLEAN_KEYS: readonly CaseFormKey[] = [
  'safe_to_leave_message',
  'incident_ongoing',
  'is_urgent',
  'safety_concern',
  'already_in_court',
]

/** Every field of the form, in the order the API lists them. */
export const CASE_FORM_KEYS = Object.keys(emptyCaseForm()) as CaseFormKey[]

/** What a field is sent as: a string, a boolean, a number or `null` (an optional field left empty). */
export type CaseFieldValue = string | boolean | number | null

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const COUNTRY = /^[A-Za-z]{2}$/
const LANGUAGE = /^[A-Za-z]{2,3}(-[A-Za-z]{2,4})?$/
const CALENDAR_DATE = /^(\d{4})-(\d{2})-(\d{2})$/

/** `2026-02-30` is not a date, whatever the pattern says. */
export function isCalendarDate(value: string): boolean {
  const parts = CALENDAR_DATE.exec(value)
  if (!parts) return false
  const [year, month, day] = [Number(parts[1]), Number(parts[2]), Number(parts[3])]
  const date = new Date(Date.UTC(year, month - 1, day))
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
}

/** Not a full RFC check (the server does that): something@something.tld, no spaces. */
export function looksLikeEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)
}

/**
 * "A real phone number with the country code" (E.164: `+`, then at most 15 digits). Spaces, dots,
 * dashes and brackets are allowed in what is typed. The server decides if the number is real.
 */
export function looksLikePhone(value: string): boolean {
  if (!value.startsWith('+') || !/^\+[\d\s().-]+$/.test(value)) return false
  const digits = value.replace(/\D/g, '').length
  return digits >= 7 && digits <= 15
}

const isOrganisationType = (type: string) => ORGANISATION_CLIENT_TYPES.includes(type)

/** The value of one field as the API wants it (trimmed, upper-cased country, `null` when an optional text is empty). */
export function apiValue(key: CaseFormKey, values: CaseFormValues): CaseFieldValue {
  if (BOOLEAN_KEYS.includes(key)) return values[key] as boolean
  const text = (values[key] as string).trim()
  if (key === 'people_affected') return text === '' ? null : Number(text)
  if (key === 'client_country' || key === 'incident_country') return text.toUpperCase()
  if (REQUIRED_KEYS.includes(key)) return text
  return text === '' ? null : text
}

function sizeProblem(value: string, min: number, max: number, ask: string): string | undefined {
  if (value.length < min) return `${ask} (at least ${min} characters).`
  if (value.length > max) return `Use at most ${max} characters (this has ${value.length}).`
  return undefined
}

/** For an optional text: empty is fine, otherwise the length limits apply. */
function optionalSize(value: string, min: number, max: number): string | undefined {
  if (value === '') return undefined
  if (value.length < min) return `Use at least ${min} characters, or leave it empty.`
  if (value.length > max) return `Use at most ${max} characters (this has ${value.length}).`
  return undefined
}

/** What is wrong with one field, if anything. Looks at that field only (see `crossFieldProblems`). */
function fieldProblem(key: CaseFormKey, values: CaseFormValues, today: string): string | undefined {
  const text = BOOLEAN_KEYS.includes(key) ? '' : (values[key] as string).trim()
  const L = CASE_LIMITS

  switch (key) {
    case 'title':
      return sizeProblem(text, L.titleMin, L.titleMax, 'Give the case a short title')
    case 'description':
      return sizeProblem(text, L.descriptionMin, L.descriptionMax, 'Describe the facts of the matter')
    case 'focus_area_id':
      return UUID.test(text) ? undefined : 'Choose a focus area.'
    case 'client_type':
      return CLIENT_TYPES.some((o) => o.value === text) ? undefined : 'Choose who the client is.'
    case 'client_name':
      return sizeProblem(text, L.nameMin, L.nameMax, "Enter the client's name")
    case 'organization_name':
      if (isOrganisationType(values.client_type.trim())) {
        return sizeProblem(text, L.nameMin, L.nameMax, 'Enter the name of the group or organisation')
      }
      return optionalSize(text, L.nameMin, L.nameMax)
    case 'client_email':
      if (text === '') return undefined
      return looksLikeEmail(text) ? undefined : 'Enter a valid email address, like name@example.org.'
    case 'client_phone':
      if (text === '') return undefined
      return looksLikePhone(text)
        ? undefined
        : 'Enter the number with its country code, starting with +, for example +234 803 555 0142.'
    case 'preferred_contact_method':
      return CONTACT_METHODS.some((o) => o.value === text) ? undefined : 'Choose how the client prefers to be contacted.'
    case 'preferred_language':
      return LANGUAGE.test(text) ? undefined : 'Enter a language code such as en, fr or yo.'
    case 'client_country':
    case 'incident_country':
      return COUNTRY.test(text) ? undefined : 'Enter the two-letter country code, for example NG.'
    case 'client_state':
    case 'incident_state':
      return sizeProblem(text, L.placeMin, L.placeMax, 'Enter the state or region')
    case 'client_city':
    case 'incident_city':
      return optionalSize(text, L.placeMin, L.placeMax)
    case 'incident_date':
      if (text === '') return undefined
      if (!isCalendarDate(text)) return 'Enter a real date.'
      return text > today ? 'The incident date cannot be in the future.' : undefined
    case 'deadline_date':
      if (text === '') return undefined
      return isCalendarDate(text) ? undefined : 'Enter a real date.'
    case 'other_parties':
      return optionalSize(text, 0, L.otherPartiesMax)
    case 'urgency_reason':
      return optionalSize(text, 0, L.urgencyReasonMax)
    case 'safety_details':
      return optionalSize(text, 0, L.safetyDetailsMax)
    case 'prior_actions':
      return optionalSize(text, 0, L.priorActionsMax)
    case 'desired_outcome':
      return optionalSize(text, 0, L.desiredOutcomeMax)
    case 'people_affected': {
      if (text === '') return undefined
      const n = /^\d{1,9}$/.test(text) ? Number(text) : NaN
      return n >= L.peopleMin && n <= L.peopleMax
        ? undefined
        : `Enter a whole number from ${L.peopleMin} to ${L.peopleMax.toLocaleString('en')}, or leave it empty.`
    }
    default:
      return undefined // the yes/no fields cannot be wrong
  }
}

/** The rules that look at two fields together. `touched` limits them to the fields being changed (edit). */
function crossFieldProblems(values: CaseFormValues, touched: (key: CaseFormKey) => boolean): FieldErrors {
  const errors: FieldErrors = {}
  if (touched('client_email') || touched('client_phone')) {
    if (values.client_email.trim() === '' && values.client_phone.trim() === '') {
      errors.client_email = 'Enter an email address or a phone number: we need a way to reach the client.'
      errors.client_phone = 'Enter a phone number or an email address: we need a way to reach the client.'
    }
  }
  return errors
}

/** `POST /cases` body. The documented required fields are always present; optional ones only when filled in. */
export interface CaseCreateBody {
  title: string
  description: string
  focus_area_id: string
  client_type: string
  client_name: string
  client_country: string
  client_state: string
  incident_country: string
  incident_state: string
  preferred_contact_method: string
  preferred_language: string
  safe_to_leave_message: boolean
  incident_ongoing: boolean
  is_urgent: boolean
  safety_concern: boolean
  already_in_court: boolean
  organization_name?: string
  client_email?: string
  client_phone?: string
  client_city?: string
  incident_date?: string
  incident_city?: string
  other_parties?: string
  urgency_reason?: string
  deadline_date?: string
  safety_details?: string
  prior_actions?: string
  people_affected?: number
  desired_outcome?: string
}

/** `PATCH /cases/{id}` body: only the fields that changed; `null` clears an optional one. */
export type CaseUpdateBody = Partial<Record<CaseFormKey, CaseFieldValue>>

/** Check a new case and build the body of `POST /cases`. `today` is the browser's `YYYY-MM-DD`. */
export function validateNewCase(values: CaseFormValues, options: { today: string }): Checked<CaseCreateBody> {
  const errors: FieldErrors = {}
  for (const key of CASE_FORM_KEYS) {
    const problem = fieldProblem(key, values, options.today)
    if (problem) errors[key] = problem
  }
  Object.assign(errors, crossFieldProblems(values, () => true))
  if (Object.keys(errors).length > 0) return { errors, body: null }

  const keepOrganisation = isOrganisationType(values.client_type.trim())
  const body: Record<string, CaseFieldValue> = {}
  for (const key of CASE_FORM_KEYS) {
    if (key === 'organization_name' && !keepOrganisation) continue
    const value = apiValue(key, values)
    if (value !== null) body[key] = value
  }
  return { errors, body: body as unknown as CaseCreateBody }
}

export interface CheckedEdit extends Checked<CaseUpdateBody> {
  /** The fields the person changed (API names). Empty: there is nothing to save. */
  changed: CaseFormKey[]
}

/**
 * Check an edit and build the body of `PATCH /cases/{id}`. Only what changed is checked and sent: a
 * value the server accepted earlier must not block a change to some other field.
 */
export function validateCaseEdit(initial: CaseFormValues, values: CaseFormValues, options: { today: string }): CheckedEdit {
  const keepOrganisation = isOrganisationType(values.client_type.trim())
  const changed = CASE_FORM_KEYS.filter((key) => {
    if (key === 'organization_name' && !keepOrganisation) return false
    return apiValue(key, initial) !== apiValue(key, values)
  })
  const isChanged = (key: CaseFormKey) => changed.includes(key)

  const errors: FieldErrors = {}
  for (const key of changed) {
    const problem = fieldProblem(key, values, options.today)
    if (problem) errors[key] = problem
  }
  // Switching to a group or organisation client needs a name, even if the name field itself was not touched.
  if (isChanged('client_type') && keepOrganisation && !isChanged('organization_name')) {
    const problem = fieldProblem('organization_name', values, options.today)
    if (problem) errors.organization_name = problem
  }
  Object.assign(errors, crossFieldProblems(values, isChanged))

  if (Object.keys(errors).length > 0) return { errors, body: null, changed }
  const body: CaseUpdateBody = {}
  for (const key of changed) body[key] = apiValue(key, values)
  return { errors, body, changed }
}

/* ------------------------------------------------------------------ the stage */

/** `PATCH` rules: open and on hold go to each other, either can be closed, a closed case can only be reopened. */
export function allowedMoves(status: string): readonly string[] {
  if (status === 'open') return ['on_hold', 'closed']
  if (status === 'on_hold') return ['open', 'closed']
  if (status === 'closed') return ['open']
  return []
}

export interface StageBody {
  status: string
  outcome?: string
  closing_notes?: string
}

/** Closing needs an outcome in the same request; reopening clears it. */
export function validateStageChange(
  current: string,
  input: { status: string; outcome: string; closingNotes: string },
): Checked<StageBody> {
  const errors: FieldErrors = {}
  const target = input.status
  if (!allowedMoves(current).includes(target)) errors.status = 'Choose where to move the case.'

  const closing = target === 'closed'
  const notes = input.closingNotes.trim()
  if (closing) {
    if (!CASE_OUTCOMES.some((o) => o.value === input.outcome)) errors.outcome = 'Choose how the case ended.'
    if (notes.length > CASE_LIMITS.closingNotesMax) {
      errors.closing_notes = `Use at most ${CASE_LIMITS.closingNotesMax} characters (this has ${notes.length}).`
    }
  }
  if (Object.keys(errors).length > 0) return { errors, body: null }

  const body: StageBody = { status: target }
  if (closing) {
    body.outcome = input.outcome
    if (notes !== '') body.closing_notes = notes
  }
  return { errors, body }
}

/* ------------------------------------------------------------------ assignments */

export interface AssignmentBody {
  lead_id: string | null
  support_ids: string[]
}

export interface AssignmentState {
  /** '' = nobody leads. */
  leadId: string
  supportIds: readonly string[]
}

/** `PUT /cases/{id}/assignments`: replaces the whole set. Both keys are always sent. */
export function validateAssignment(
  initial: AssignmentState,
  input: AssignmentState,
): Checked<AssignmentBody> & { changed: boolean } {
  const errors: FieldErrors = {}
  const leadId = input.leadId.trim()
  // The lead is not also a supporter; a person listed twice counts once.
  const supportIds = [...new Set(input.supportIds)].filter((id) => id !== leadId)

  if (leadId !== '' && !UUID.test(leadId)) errors.lead_id = 'Choose the lead from the list.'
  if (supportIds.length > CASE_LIMITS.supportMax) {
    errors.support_ids = `A case can have at most ${CASE_LIMITS.supportMax} supporting paralegals (you chose ${supportIds.length}).`
  }
  if (supportIds.some((id) => !UUID.test(id))) errors.support_ids = 'Choose the supporting paralegals from the list.'

  const before = [...new Set(initial.supportIds)].filter((id) => id !== initial.leadId)
  const changed =
    leadId !== initial.leadId || supportIds.length !== before.length || supportIds.some((id) => !before.includes(id))

  if (Object.keys(errors).length > 0) return { errors, body: null, changed }
  return { errors, body: { lead_id: leadId === '' ? null : leadId, support_ids: supportIds }, changed }
}

/* ------------------------------------------------------------------ notes */

export interface NoteBody {
  kind: string
  body: string
  occurred_at?: string
}

export interface NoteInput {
  kind: string
  body: string
  /** An `<input type="datetime-local">` value (`YYYY-MM-DDTHH:mm`, the browser's own timezone), or ''. */
  occurredAt: string
}

/** `POST /cases/{id}/notes`. `now` is `Date.now()`, passed in so this stays pure. */
export function validateNote(input: NoteInput, options: { now: number }): Checked<NoteBody> {
  const errors: FieldErrors = {}
  const body = input.body.trim()
  if (body === '') errors.body = 'Write the note before adding it.'
  else if (body.length > CASE_LIMITS.noteBodyMax) {
    errors.body = `A note can have at most ${CASE_LIMITS.noteBodyMax.toLocaleString('en')} characters (this has ${body.length.toLocaleString('en')}). Split it into two notes.`
  }
  if (!NOTE_KINDS.some((o) => o.value === input.kind)) errors.kind = 'Choose what the note is about.'

  let occurred: string | undefined
  if (input.occurredAt.trim() !== '') {
    const when = new Date(input.occurredAt)
    if (Number.isNaN(when.getTime())) errors.occurred_at = 'Enter a real date and time.'
    else if (when.getTime() > options.now + CASE_LIMITS.noteAheadMs) {
      errors.occurred_at = 'This can be at most a day ahead. A note records what has happened.'
    } else occurred = when.toISOString()
  }

  if (Object.keys(errors).length > 0) return { errors, body: null }
  return { errors, body: { kind: input.kind, body, ...(occurred ? { occurred_at: occurred } : {}) } }
}

/* ------------------------------------------------------------------ the server's answers */

/**
 * Put the server's `details` on the form's fields. The API names a list item `support_ids.3`; the
 * form has one control for the list, so that becomes `support_ids`.
 */
export function formFieldErrors(serverErrors: Readonly<Record<string, string>>): FieldErrors {
  const out: FieldErrors = {}
  for (const [field, message] of Object.entries(serverErrors)) {
    out[field.replace(/\.\d+$/, '')] ??= message
  }
  return out
}
