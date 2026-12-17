import { useResource } from '../../../hooks/useResource'
import { caseTeamApi } from '../../../services/caseTeamApi'
import { caseWriteAccess, type CaseTeamMember, type WriteAccess } from '../../../services/caseTeam'
import { useApp } from '../../../state/AppContext'
import { useCan } from '../../../state/useCan'

export interface CaseWriteAccess {
  /** `allowed` and `unknown` both show the controls; `denied` hides them; `checking` waits. */
  access: WriteAccess
  /** Show the add/change controls. */
  mayWrite: boolean
  /** A supervisor with `edit_cases` AND `view_all_cases`: the only people who may hide a document or see hidden ones. */
  mayEditEveryCase: boolean
  /** Who works on the case (the lead and the assignees); empty until read, or when it could not be. */
  team: readonly CaseTeamMember[]
  userId: string | null
}

/**
 * May the signed-in person add or change things on THIS case? The documented rule for parties,
 * documents and tasks is "only a paralegal assigned to the case, or a supervisor with `edit_cases`
 * AND `view_all_cases`". The permissions are on the profile; who is assigned is on the case
 * (`GET /cases/{id}`), which is only read when it is needed (a supervisor with both permissions is
 * allowed without it). The server enforces the same rule, so this only decides what to show, and
 * every write still handles its 403.
 *
 * `needTeam`: also read the team although the permissions already answer (the task form offers the
 * people who work on the case).
 */
export function useCaseWriteAccess(caseId: string, options: { needTeam?: boolean } = {}): CaseWriteAccess {
  const { user } = useApp()
  const can = useCan()
  const mayEditEveryCase = can({ all: ['edit_cases', 'view_all_cases'] })
  const readTeam = Boolean(options.needTeam) || !mayEditEveryCase

  const team = useResource<readonly CaseTeamMember[]>(`case-team:${caseId}:${readTeam}`, (signal) =>
    readTeam ? caseTeamApi.get(caseId, signal) : Promise.resolve([]),
  )

  const userId = user?.id ?? null
  const access = caseWriteAccess({
    mayEditEveryCase,
    userId,
    team: team.data ?? null,
    teamFailed: team.error !== null,
  })

  return { access, mayWrite: access === 'allowed' || access === 'unknown', mayEditEveryCase, team: team.data ?? [], userId }
}
