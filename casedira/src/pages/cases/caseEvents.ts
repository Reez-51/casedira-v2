/**
 * A case's history in words. Pure (no React), so the unit tests run it as is.
 *
 * The API's events (`CaseEvent`) are rows: `{ event: 'status_changed', from_value: 'open', to_value:
 * 'closed', reason: 'resolved', actor, profile, detail }`. This turns one into "Ngozi Eze changed the
 * stage from Open to Closed" plus an optional second line. The 15 documented types have their own
 * sentence; a type this app has not heard of (the API may add one) is shown by name, never dropped.
 */
import { formatDate, titleCase } from '../../format.ts'
import { CASE_OUTCOMES, CASE_STATUSES, labelOf } from '../../forms/case.ts'
import type { CaseEvent, PersonRef } from '../../services/cases.ts'

/** A name for a person. `full_name` is `null` when the signed-in person may not see staff profiles. */
export function personLabel(person: PersonRef | null | undefined): string {
  if (!person) return 'Nobody'
  const name = person.full_name?.trim()
  // Several hidden names would all read "A colleague": the start of the id tells them apart.
  return name || `A colleague (${person.id.slice(0, 8)})`
}

export interface EventContext {
  /** The name of a focus area by id (events hold ids). `undefined`: not known to this person. */
  focusAreaName: (id: string) => string | undefined
}

export interface EventSummary {
  /** Who did it: a name, or "The system" when the server itself did. */
  actor: string
  /** What they did, to follow the actor: "changed the stage from Open to Closed". */
  action: string
  /** A second line (the reason, the file name...), or `null`. */
  note: string | null
}

const PARTY_ROLES: Record<string, string> = {
  opposing_party: 'opposing party',
  witness: 'witness',
  counsel: 'counsel',
  other: 'other',
}

const lower = (value: string) => value.toLowerCase()
const partyRole = (value: string | null) => (value ? (PARTY_ROLES[value] ?? lower(titleCase(value))) : 'party')
const roleName = (value: string | null) => (value ? lower(titleCase(value)) : 'a different role')
const stageName = (value: string | null) => labelOf(CASE_STATUSES, value)
const CALENDAR_DATE = /^\d{4}-\d{2}-\d{2}$/
/** A rescheduled task's values may be dates (`2026-12-20`) or other text: dates are made readable. */
const plainValue = (value: string | null) => (value ? (CALENDAR_DATE.test(value) ? formatDate(value) : value) : 'nothing')

export function describeEvent(event: CaseEvent, context: EventContext): EventSummary {
  const actor = event.actor ? personLabel(event.actor) : 'The system'
  const who = event.profile ? personLabel(event.profile) : 'a staff member'
  const area = (id: string | null) => (id ? (context.focusAreaName(id) ?? 'another focus area') : 'no focus area')
  const reason = event.reason ? `Reason: ${event.reason}` : null
  const detail = event.detail || null
  const done = (action: string, note: string | null = null): EventSummary => ({ actor, action, note })

  switch (event.event) {
    case 'created':
      return done('opened the case')

    case 'status_changed': {
      const action = event.from_value
        ? `changed the stage from ${stageName(event.from_value)} to ${stageName(event.to_value)}`
        : `set the stage to ${stageName(event.to_value)}`
      // For a closed case the reason is the outcome.
      const outcome = event.reason ? `Outcome: ${labelOf(CASE_OUTCOMES, event.reason)}` : null
      return done(action, outcome)
    }

    case 'focus_area_changed':
      return done(
        event.from_value
          ? `moved the case from ${area(event.from_value)} to ${area(event.to_value)}`
          : `set the focus area to ${area(event.to_value)}`,
      )

    case 'urgency_changed':
      return done(
        event.to_value === 'true'
          ? 'marked the case urgent'
          : event.to_value === 'false'
            ? 'removed the urgent mark'
            : 'changed whether the case is urgent',
        reason,
      )

    case 'assigned':
      return done(`assigned ${who} to the case${event.to_value ? ` as ${roleName(event.to_value)}` : ''}`)

    case 'unassigned':
      return done(`removed ${who} from the case`, detail)

    case 'role_changed':
      return done(`changed the role of ${who} from ${roleName(event.from_value)} to ${roleName(event.to_value)}`)

    case 'party_added':
      return done(`added a party${detail ? `: ${detail}` : ''} (${partyRole(event.to_value ?? event.from_value)})`)

    case 'party_removed':
      return done(`removed a party${detail ? `: ${detail}` : ''} (${partyRole(event.from_value ?? event.to_value)})`)

    case 'document_added':
      return done(`added a document${detail ? `: ${detail}` : ''}`)

    case 'document_removed':
      return done(`removed a document${detail ? `: ${detail}` : ''}`, reason)

    case 'task_added':
      return done(`added a task${detail ? `: ${detail}` : ''}`)

    case 'task_status_changed':
      return done(
        event.from_value || event.to_value
          ? `changed a task's status from ${lower(titleCase(event.from_value))} to ${lower(titleCase(event.to_value))}`
          : "changed a task's status",
        detail,
      )

    case 'task_rescheduled':
      return done(
        event.from_value || event.to_value
          ? `moved a task from ${plainValue(event.from_value)} to ${plainValue(event.to_value)}`
          : "changed a task's date or time",
        detail,
      )

    case 'task_assigned':
      return done(event.profile ? `gave a task to ${who}` : 'changed who a task is assigned to', detail)

    default:
      // A type this app does not know yet: say what the API called it, with whatever it sent.
      return done(`recorded: ${titleCase(event.event)}`, detail ?? reason)
  }
}
