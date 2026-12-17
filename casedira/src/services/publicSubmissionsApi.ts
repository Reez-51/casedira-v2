import { http } from '../http'
import { createPublicSubmissionsApi } from './publicSubmissions.ts'

export const publicSubmissionsApi = createPublicSubmissionsApi(http)
