import { http } from '../http'
import { createTasksApi } from './tasks.ts'

export const tasksApi = createTasksApi(http)
