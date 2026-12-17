import { http } from '../http'
import { createCasePartiesApi } from './caseParties.ts'

export const casePartiesApi = createCasePartiesApi(http)
