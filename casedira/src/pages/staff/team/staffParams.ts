import { defineParams, param } from '../../../url'
import { HISTORY_ACTIONS } from '../../../forms/staff'

/*
 * What the team screens keep in the address bar, so a refresh or a shared link shows the same list.
 * Every key belongs to ONE schema in the whole app, so these carry a prefix (`staff…`, `hist…`):
 * the case list already owns `page`.
 */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** `/staff`: the team list. `staffQ` holds what the search box shows; a term under 2 characters is not sent. */
export const staffListParams = defineParams('staffList', {
  staffPage: param.int(1, { min: 1, max: 100_000, history: 'push' }),
  staffQ: param.string('', { maxLength: 100 }),
  staffRole: param.oneOf(['supervisor', 'paralegal'], null),
  staffStatus: param.oneOf(['active', 'suspended'], null),
})

/** `/staff/history`: the audit trail. `histTarget` / `histActor` are person ids (a link from a person's page). */
export const staffHistoryParams = defineParams('staffHistory', {
  histPage: param.int(1, { min: 1, max: 100_000, history: 'push' }),
  histAction: param.oneOf(HISTORY_ACTIONS, null),
  histTarget: param.string(null, { pattern: UUID, maxLength: 36 }),
  histActor: param.string(null, { pattern: UUID, maxLength: 36 }),
})
