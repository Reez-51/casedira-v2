import { http } from '../http'
import { createFocusAreasApi } from './focusAreas.ts'

/** The focus-area calls on the app's own client. Pages import this, never `../http`. */
export const focusAreasApi = createFocusAreasApi(http)
