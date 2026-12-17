import { http } from '../http'
import { createPublicApplicationsApi } from './publicApplications.ts'

export const publicApplicationsApi = createPublicApplicationsApi(http)
