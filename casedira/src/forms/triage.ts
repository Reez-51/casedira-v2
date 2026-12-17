/**
 * The rules the two review desks (case submissions and paralegal applications) share: what a reason and
 * a note may be, and how to send only what changed. Pure (no React), so it is unit-tested. This saves a
 * round trip; the server enforces the same rules and its `400 VALIDATION_ERROR` details are shown on the
 * fields when it disagrees.
 */

/** Limits from `PATCH /submissions/{id}` and `PATCH /applications/{id}` (the same in both). */
export const TRIAGE_LIMITS = {
  reviewNotesMax: 5000,
  publicMessageMax: 1000,
  /** `decline_reason` / `status_reason`: "2 to 2000 characters" when required. */
  reasonMin: 2,
  reasonMax: 2000,
} as const

/** Field name -> message. `_form` is for something that belongs to no single field. */
export type FieldErrors = Record<string, string>
export const FORM_ERROR = '_form'

/** What a check returns: the request body to send, or the messages to show (never both). */
export interface Checked<B> {
  body: B | null
  errors: FieldErrors
}

export const accept = <B>(body: B): Checked<B> => ({ body, errors: {} })
export const reject = <B>(errors: FieldErrors): Checked<B> => ({ body: null, errors })

/** Stored text, for comparing: surrounding blanks do not count, and nothing is the same as empty. */
export const normalizeText = (value: string | null | undefined): string => (value ?? '').trim()

/**
 * A reason (a decline, a rejection, a withdrawal): 2-2000 characters, and NEW text, not the same as the
 * previous reason. Returns the message, or `null` when it is fine.
 */
export function reasonProblem(reason: string, previous: string | null | undefined): string | null {
  const text = normalizeText(reason)
  if (text.length < TRIAGE_LIMITS.reasonMin) return `Write the reason (at least ${TRIAGE_LIMITS.reasonMin} characters).`
  if (text.length > TRIAGE_LIMITS.reasonMax) return `The reason can be at most ${TRIAGE_LIMITS.reasonMax} characters.`
  if (previous && text === normalizeText(previous)) return 'Write a new reason: it must not be the same as the previous one.'
  return null
}

export interface NotesInput {
  reviewNotes: string
  publicMessage: string
}

export interface NotesCurrent {
  review_notes: string | null
  public_message: string | null
}

/** The notes part of a PATCH: `null` clears a text (the API takes `null` or an empty string). */
export interface NotesPatch {
  review_notes?: string | null
  public_message?: string | null
}

/** The text to send for a box: what was typed, or `null` to clear it. */
const textOrNull = (value: string): string | null => normalizeText(value) || null

/**
 * Only the notes that changed. Nothing changed is not an error to the server (it needs at least one
 * field), so it is caught here with a sentence.
 */
export function buildNotesPatch(current: NotesCurrent, input: NotesInput): Checked<NotesPatch> {
  const errors: FieldErrors = {}
  const body: NotesPatch = {}

  const notes = normalizeText(input.reviewNotes)
  if (notes.length > TRIAGE_LIMITS.reviewNotesMax) errors.review_notes = `Notes can be at most ${TRIAGE_LIMITS.reviewNotesMax} characters.`
  else if (notes !== normalizeText(current.review_notes)) body.review_notes = textOrNull(input.reviewNotes)

  const message = normalizeText(input.publicMessage)
  if (message.length > TRIAGE_LIMITS.publicMessageMax) errors.public_message = `The message can be at most ${TRIAGE_LIMITS.publicMessageMax} characters.`
  else if (message !== normalizeText(current.public_message)) body.public_message = textOrNull(input.publicMessage)

  if (Object.keys(errors).length > 0) return reject(errors)
  if (Object.keys(body).length === 0) return reject({ [FORM_ERROR]: 'Nothing to save: you have not changed anything.' })
  return accept(body)
}
