import { http } from '../http'
import { createPasswordResetApi } from './passwordReset.ts'

export const passwordResetApi = createPasswordResetApi(http)
