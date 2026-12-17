import { useOutletContext } from 'react-router-dom'
import type { CaseRecord } from '../../services/casesApi'

/**
 * What `CaseLayout` hands to the case sections it frames (through the router's `<Outlet context>`).
 * The layout loads `GET /cases/{id}` ONCE; the sections that need the case (the overview, the notes
 * form) read it here instead of fetching again. The other sections (parties, documents, tasks) do
 * not need it: they only use `useParams().caseId` and their own endpoints.
 */
export interface CaseContextValue {
  /** The case as last loaded. */
  caseRecord: CaseRecord
  /** Ask the server for the case again (after saving something). The current case stays on screen meanwhile. */
  reload: () => void
  /** A reload is in flight: `caseRecord` is the previous answer. */
  refreshing: boolean
}

/** The loaded case of the enclosing `CaseLayout`. Only valid inside a case section. */
export function useCaseContext(): CaseContextValue {
  return useOutletContext<CaseContextValue>()
}
