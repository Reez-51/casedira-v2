/** The case calls on the configured API. Pages import this, never `../http` (see `./cases.ts`). */
import { http } from '../http'
import { createCasesApi } from './cases.ts'

export const casesApi = createCasesApi(http)

export type {
  AssignablePerson,
  CaseAssignee,
  CaseEvent,
  CaseNote,
  CaseRecord,
  FocusAreaRef,
  NotesPage,
  PageInfo,
  PersonRef,
  TimelineItem,
  TimelinePage,
} from './cases.ts'
