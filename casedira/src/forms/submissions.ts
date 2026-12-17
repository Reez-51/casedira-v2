import { titleCase } from '../format.ts'
import { searchTerm } from '../services/inboxParsing.ts'
import {
  CONFLICT_CHECKS,
  type ConvertBody,
  type SubmissionListQuery,
  type SubmissionTargetStatus,
  type SubmissionUpdate,
} from '../services/submissions.ts'
import { accept, reasonProblem, reject, normalizeText, type Checked } from './triage.ts'

/**
 * The rules of the submissions inbox: which stage moves exist, what a decline or an acceptance needs,
 * and how the filters of the list become a request. Pure (no React), so it is unit-tested. The server
 * (and the database) enforce the same rules; this only saves a round trip and says it in plain words.
 */

/* ---- the list's filters -------------------------------------------------------------------------- */

/** `sub_area` in the URL when the person was "not sure" of the focus area (the API's `unassigned=true`). */
export const AREA_NONE = 'none'

/** How many submissions to ask for per page (the server's own default). */
export const SUBMISSIONS_PAGE_SIZE = 20

/** The filters as the URL holds them (see `submissionListParams`). */
export interface SubmissionFilters {
  page: number
  status: string | null
  check: string | null
  /** `yes`: only urgent, `no`: only the others, `null`: both. */
  urgent: string | null
  safety: string | null
  /** A focus area id, `none` (no focus area) or `null` (any). */
  area: string | null
  q: string
  sort: string
}

const triState = (value: string | null): boolean | undefined => (value === 'yes' ? true : value === 'no' ? false : undefined)

/** The request for a set of filters. A search that is too short is left out (the server refuses it). */
export function toSubmissionQuery(filters: SubmissionFilters, limit = SUBMISSIONS_PAGE_SIZE): SubmissionListQuery {
  return {
    page: filters.page,
    limit,
    status: filters.status ?? undefined,
    conflict_check: filters.check ?? undefined,
    urgent: triState(filters.urgent),
    safety: triState(filters.safety),
    focus_area_id: filters.area && filters.area !== AREA_NONE ? filters.area : undefined,
    unassigned: filters.area === AREA_NONE ? true : undefined,
    q: searchTerm(filters.q),
    sort: filters.sort,
  }
}

/** Is anything narrowing the list? (The sort order does not narrow it; a 1-character search is not sent.) */
export function hasSubmissionFilters(filters: SubmissionFilters): boolean {
  return (
    filters.status !== null ||
    filters.check !== null ||
    filters.urgent !== null ||
    filters.safety !== null ||
    filters.area !== null ||
    searchTerm(filters.q) !== undefined
  )
}

/* ---- the stage ----------------------------------------------------------------------------------- */

/**
 * `PATCH /submissions/{id}`: "`new` to `in_review` or `declined`; `in_review` to `accepted` or `declined`;
 * `accepted` or `declined` back to `in_review`. `converted` is set only when the submission is turned
 * into a case, never by hand." A stage the document does not list has no moves here (the server decides).
 */
const MOVES: Readonly<Record<string, readonly SubmissionTargetStatus[]>> = {
  new: ['in_review', 'declined'],
  in_review: ['accepted', 'declined'],
  accepted: ['in_review'],
  declined: ['in_review'],
  converted: [],
}

export function allowedSubmissionMoves(from: string): readonly SubmissionTargetStatus[] {
  return Object.hasOwn(MOVES, from) ? MOVES[from] : []
}

/** "Accepting needs the conflict check to be `clear`": the sentence when it is not, else `null`. */
export function acceptBlocker(conflictCheck: string): string | null {
  return conflictCheck === 'clear' ? null : 'Record the conflict check as Clear first: a submission can only be accepted when it is.'
}

export interface SubmissionStageCurrent {
  status: string
  conflict_check: string
  decline_reason: string | null
}

/**
 * Moving to another stage. Declining needs a NEW `decline_reason` (internal, never shown to the
 * submitter); accepting needs the conflict check to be clear.
 */
export function checkSubmissionStage(
  current: SubmissionStageCurrent,
  input: { status: string; declineReason: string },
): Checked<SubmissionUpdate> {
  const allowed = allowedSubmissionMoves(current.status)
  const target = allowed.find((s) => s === input.status)
  if (!input.status) return reject({ status: 'Choose the stage to move it to.' })
  if (!target) return reject({ status: `A submission that is ${titleCase(current.status).toLowerCase()} cannot move to ${titleCase(input.status).toLowerCase()}.` })

  if (target === 'accepted') {
    const blocker = acceptBlocker(current.conflict_check)
    if (blocker) return reject({ status: blocker })
  }
  if (target === 'declined') {
    const problem = reasonProblem(input.declineReason, current.decline_reason)
    if (problem) return reject({ decline_reason: problem })
    return accept({ status: target, decline_reason: normalizeText(input.declineReason) })
  }
  return accept({ status: target })
}

/* ---- the conflict check -------------------------------------------------------------------------- */

/** "While accepted, the check cannot be changed away from `clear`." */
export function allowedConflictChecks(status: string) {
  return status === 'accepted' ? CONFLICT_CHECKS.filter((c) => c === 'clear') : CONFLICT_CHECKS
}

export function checkConflictChange(current: { status: string; conflict_check: string }, next: string): Checked<SubmissionUpdate> {
  const value = CONFLICT_CHECKS.find((c) => c === next)
  if (!value) return reject({ conflict_check: 'Choose the result of the conflict check.' })
  if (value === current.conflict_check) return reject({ conflict_check: `The conflict check is already ${titleCase(value).toLowerCase()}.` })
  if (current.status === 'accepted' && value !== 'clear') {
    return reject({ conflict_check: 'While a submission is accepted its conflict check must stay Clear. Move it back to in review first.' })
  }
  return accept({ conflict_check: value })
}

/* ---- turning it into a case ---------------------------------------------------------------------- */

/** An id as the API writes them (a UUID): all the check a select's value needs. */
export const looksLikeId = (value: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)

/**
 * `POST /submissions/{id}/convert`: "If the person was 'not sure' (no focus area), send `focus_area_id`
 * (`400` otherwise)". When the submission has a focus area, the case takes it and nothing is sent.
 */
export function checkConvert(input: { hasFocusArea: boolean; focusAreaId: string }): Checked<ConvertBody> {
  if (input.hasFocusArea) return accept({})
  if (!looksLikeId(input.focusAreaId)) return reject({ focus_area_id: 'Choose the focus area the case belongs to: this submission has none yet.' })
  return accept({ focus_area_id: input.focusAreaId })
}
