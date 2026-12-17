import { http } from '../http'
import { createSubmissionsApi } from './submissions.ts'

/** The staff inbox of case submissions, on the app's HTTP client. Pages import this, not `http`. */
export const submissionsApi = createSubmissionsApi(http)
