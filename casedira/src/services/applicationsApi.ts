import { http } from '../http'
import { createApplicationsApi } from './applications.ts'

/** Paralegal applications for the staff, on the app's HTTP client. Pages import this, not `http`. */
export const applicationsApi = createApplicationsApi(http)
