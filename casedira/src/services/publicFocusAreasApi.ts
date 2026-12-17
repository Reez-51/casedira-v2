import { http } from '../http'
import { createPublicFocusAreasApi } from './publicFocusAreas.ts'

export const publicFocusAreasApi = createPublicFocusAreasApi(http)
