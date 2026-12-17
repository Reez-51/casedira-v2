import { http } from '../http'
import { createStaffApi } from './staff.ts'

/** The team calls on the app's own client. Pages import this, never `../http`. */
export const staffApi = createStaffApi(http)
