// The imports spell out `.ts` (and load the url engine's pure core) so that tests/inboxParams.test.ts can
// run this file in Node: the schema decides what a hostile address becomes, and that is worth a test.
import { AREA_NONE, type SubmissionFilters } from '../../../forms/submissions.ts'
import { SEARCH_MAX_LENGTH } from '../../../services/inboxParsing.ts'
import { CONFLICT_CHECKS, SUBMISSION_SORTS, SUBMISSION_STATUSES } from '../../../services/submissions.ts'
import { defineParams, param, type ParamSchema, type Params } from '../../../url/params.ts'

/**
 * The inbox's page, filters and search live in the URL (`/submissions?sub_status=new&sub_page=2`), so a
 * refresh keeps them and a link opens the same view. The keys carry a `sub_` prefix because a URL key
 * belongs to exactly one schema in the whole app (the case list owns `page`).
 *
 * Moving to another page is a history step (Back undoes it); a filter or the search only replaces the
 * current entry. Defaults are left out of the URL: the sort is `priority`, the order the documentation
 * recommends for an inbox (safety concerns first, then urgent ones, oldest first within each group).
 */
export const submissionListParams = defineParams('submissionList', {
  sub_page: param.int(1, { min: 1, max: 100_000, history: 'push' }),
  sub_status: param.oneOf(SUBMISSION_STATUSES, null),
  sub_check: param.oneOf(CONFLICT_CHECKS, null),
  sub_urgent: param.oneOf(['yes', 'no'], null),
  sub_safety: param.oneOf(['yes', 'no'], null),
  /** A focus area id, or `none` for the submissions whose person was "not sure". */
  sub_area: param.string(null, { maxLength: 36, pattern: new RegExp(`^(${AREA_NONE}|[0-9a-fA-F-]{36})$`) }),
  sub_q: param.string('', { maxLength: SEARCH_MAX_LENGTH }),
  sub_sort: param.oneOf(SUBMISSION_SORTS, 'priority'),
})

type Values = (typeof submissionListParams) extends ParamSchema<infer S> ? Params<S> : never

/** The URL's values under the names the rules use. */
export const toFilters = (v: Values): SubmissionFilters => ({
  page: v.sub_page,
  status: v.sub_status,
  check: v.sub_check,
  urgent: v.sub_urgent,
  safety: v.sub_safety,
  area: v.sub_area,
  q: v.sub_q,
  sort: v.sub_sort,
})

/** A change to the filters, under the URL's names. `undefined` puts a key back to its default. */
export function toPatch(change: Partial<SubmissionFilters>): Partial<Values> {
  const patch: Partial<Values> = {}
  if ('page' in change) patch.sub_page = change.page
  if ('status' in change) patch.sub_status = (change.status ?? undefined) as Values['sub_status'] | undefined
  if ('check' in change) patch.sub_check = (change.check ?? undefined) as Values['sub_check'] | undefined
  if ('urgent' in change) patch.sub_urgent = (change.urgent ?? undefined) as Values['sub_urgent'] | undefined
  if ('safety' in change) patch.sub_safety = (change.safety ?? undefined) as Values['sub_safety'] | undefined
  if ('area' in change) patch.sub_area = change.area ?? undefined
  if ('q' in change) patch.sub_q = change.q
  if ('sort' in change) patch.sub_sort = change.sort as Values['sub_sort'] | undefined
  return patch
}
