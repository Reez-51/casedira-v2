import { titleCase } from '../format.ts'
import { searchTerm } from '../services/inboxParsing.ts'
import type {
  ApplicationListQuery,
  ApplicationStatus,
  ApplicationUpdate,
  InviteApplicantBody,
} from '../services/applications.ts'
import { accept, normalizeText, reasonProblem, reject, type Checked } from './triage.ts'

/**
 * The rules of the paralegal applications desk: which stage moves exist, what a rejection or a
 * withdrawal needs, when an invitation can go out, and how the list's filters become a request. Pure
 * (no React), so it is unit-tested. The server (and the database) enforce the same rules; this only
 * saves a round trip and says it in plain words.
 */

/* ---- the list's filters -------------------------------------------------------------------------- */

/** How many applications to ask for per page (the server's own default). */
export const APPLICATIONS_PAGE_SIZE = 20

/** The filters as the URL holds them (see `applicationListParams`). */
export interface ApplicationFilters {
  page: number
  status: string | null
  q: string
}

export function toApplicationQuery(filters: ApplicationFilters, limit = APPLICATIONS_PAGE_SIZE): ApplicationListQuery {
  return { page: filters.page, limit, status: filters.status ?? undefined, q: searchTerm(filters.q) }
}

/** Is anything narrowing the list? (A 1-character search is not sent.) */
export function hasApplicationFilters(filters: ApplicationFilters): boolean {
  return filters.status !== null || searchTerm(filters.q) !== undefined
}

/* ---- the stage ----------------------------------------------------------------------------------- */

/** The stages whose change needs an internal `status_reason`. */
export const REASON_STATUSES: readonly ApplicationStatus[] = ['rejected', 'withdrawn']

/**
 * `PATCH /applications/{id}`: "`pending` to `processing`, `rejected` or `withdrawn`; `processing` to
 * `accepted`, `rejected`, `withdrawn` or back to `pending`; `accepted` back to `processing` (only until
 * the person has been invited); `rejected` back to `processing`. `withdrawn` is final."
 */
const MOVES: Readonly<Record<string, readonly ApplicationStatus[]>> = {
  pending: ['processing', 'rejected', 'withdrawn'],
  processing: ['accepted', 'rejected', 'withdrawn', 'pending'],
  accepted: ['processing'],
  rejected: ['processing'],
  withdrawn: [],
}

/** `invited`: an account has already been made from this application (`invited_profile_id` or `invited_at`). */
export function allowedApplicationMoves(from: string, invited: boolean): readonly ApplicationStatus[] {
  if (from === 'accepted' && invited) return []
  return Object.hasOwn(MOVES, from) ? MOVES[from] : []
}

export interface ApplicationStageCurrent {
  status: string
  status_reason: string | null
  invited: boolean
}

/** Rejecting or withdrawing needs a NEW `status_reason` (internal, never shown to the applicant). */
export function checkApplicationStage(current: ApplicationStageCurrent, input: { status: string; reason: string }): Checked<ApplicationUpdate> {
  if (!input.status) return reject({ status: 'Choose the stage to move it to.' })
  const target = allowedApplicationMoves(current.status, current.invited).find((s) => s === input.status)
  if (!target) {
    return reject({ status: `An application that is ${titleCase(current.status).toLowerCase()} cannot move to ${titleCase(input.status).toLowerCase()}.` })
  }
  if (REASON_STATUSES.includes(target)) {
    const problem = reasonProblem(input.reason, current.status_reason)
    if (problem) return reject({ status_reason: problem })
    return accept({ status: target, status_reason: normalizeText(input.reason) })
  }
  return accept({ status: target })
}

/* ---- the invitation ------------------------------------------------------------------------------ */

/** "Only an `accepted` application that has not been invited yet can be invited." */
export function canInviteApplicant(application: { status: string; invited_profile_id: string | null; invited_at: string | null }): boolean {
  return application.status === 'accepted' && !application.invited_profile_id && !application.invited_at
}

/**
 * `assign_focus_areas` needs `manage_paralegal_focus`: "send `false` without it" (`403` otherwise). It
 * is always sent explicitly, because the documented default is `true`.
 */
export function buildInviteBody(input: { mayAssignFocus: boolean; assignFocusAreas: boolean }): InviteApplicantBody {
  return { assign_focus_areas: input.mayAssignFocus && input.assignFocusAreas }
}
