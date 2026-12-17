// The imports spell out `.ts` (and load the url engine's pure core) so that tests/inboxParams.test.ts can
// run this file in Node: the schema decides what a hostile address becomes, and that is worth a test.
import type { ApplicationFilters } from '../../../forms/applications.ts'
import { APPLICATION_STATUSES } from '../../../services/applications.ts'
import { SEARCH_MAX_LENGTH } from '../../../services/inboxParsing.ts'
import { defineParams, param, type ParamSchema, type Params } from '../../../url/params.ts'

/**
 * The applications list's page, stage filter and search live in the URL
 * (`/applications?appl_status=pending&appl_page=2`), so a refresh keeps them and a link opens the same
 * view. The keys carry an `appl_` prefix because a URL key belongs to exactly one schema in the whole app.
 * Moving to another page is a history step (Back undoes it); the filter and the search replace the entry.
 */
export const applicationListParams = defineParams('applicationList', {
  appl_page: param.int(1, { min: 1, max: 100_000, history: 'push' }),
  appl_status: param.oneOf(APPLICATION_STATUSES, null),
  appl_q: param.string('', { maxLength: SEARCH_MAX_LENGTH }),
})

type Values = (typeof applicationListParams) extends ParamSchema<infer S> ? Params<S> : never

/** The URL's values under the names the rules use. */
export const toFilters = (v: Values): ApplicationFilters => ({ page: v.appl_page, status: v.appl_status, q: v.appl_q })

/** A change to the filters, under the URL's names. `undefined` puts a key back to its default. */
export function toPatch(change: Partial<ApplicationFilters>): Partial<Values> {
  const patch: Partial<Values> = {}
  if ('page' in change) patch.appl_page = change.page
  if ('status' in change) patch.appl_status = (change.status ?? undefined) as Values['appl_status'] | undefined
  if ('q' in change) patch.appl_q = change.q
  return patch
}
