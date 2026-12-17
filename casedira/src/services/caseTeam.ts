import type { HttpClient } from '../http/client.ts'
import { enc, invalidResponse, isRec, readOneOf, readPerson, type PersonRef } from './caseReaders.ts'

/*
 * Who works on a case. The parties, documents and tasks screens need it for two documented reasons:
 *   - "Allowed for only a paralegal assigned to the case, or a supervisor with edit_cases AND
 *     view_all_cases": whether to offer the add/change buttons;
 *   - a task may be given only "to somebody who works on this case": the people to choose from.
 * It is read from `GET /cases/{id}` (`lead` + `assignees`; "anyone who may see the case", else 404).
 */

export interface CaseTeamMember extends PersonRef {
  role: 'lead' | 'support'
}

/** `assignees` is "everyone on the case, the lead first"; the lead is added if the list left them out. */
export function parseTeam(raw: unknown): CaseTeamMember[] {
  const detail = isRec(raw) && isRec(raw.case) ? raw.case : null
  if (!detail) throw invalidResponse()

  const team: CaseTeamMember[] = []
  const add = (person: PersonRef | null, role: unknown, fallback: CaseTeamMember['role']) => {
    if (!person || team.some((member) => member.id === person.id)) return
    team.push({ ...person, role: readOneOf(role, ['lead', 'support'] as const) ?? fallback })
  }

  for (const item of Array.isArray(detail.assignees) ? detail.assignees : []) {
    add(readPerson(item), isRec(item) ? item.role : undefined, 'support')
  }
  add(readPerson(detail.lead), 'lead', 'lead')
  return team
}

export function createCaseTeamApi(client: HttpClient) {
  return {
    /** The lead and everyone else assigned to the case. */
    async get(caseId: string, signal?: AbortSignal): Promise<CaseTeamMember[]> {
      return parseTeam(await client.get(`/cases/${enc(caseId)}`, { signal }))
    },
  }
}

export type CaseTeamApi = ReturnType<typeof createCaseTeamApi>

/**
 * `allowed`: show the add/change controls. `denied`: hide them and say why. `checking`: the team has
 * not arrived yet. `unknown`: it could not be read; show the controls anyway, because the server
 * decides and answers 403 with a sentence if the person may not (hiding a button that would work is worse).
 */
export type WriteAccess = 'checking' | 'allowed' | 'denied' | 'unknown'

export function caseWriteAccess(input: {
  /** `edit_cases` and `view_all_cases`: a supervisor who may edit every case. */
  mayEditEveryCase: boolean
  userId: string | null
  /** `null` until it has been read. */
  team: readonly CaseTeamMember[] | null
  teamFailed: boolean
}): WriteAccess {
  if (input.mayEditEveryCase) return 'allowed'
  if (input.teamFailed) return 'unknown'
  if (input.team === null) return 'checking'
  return input.userId !== null && input.team.some((member) => member.id === input.userId) ? 'allowed' : 'denied'
}
