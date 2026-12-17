import { http } from '../http'
import { createCaseTeamApi } from './caseTeam.ts'

export const caseTeamApi = createCaseTeamApi(http)
