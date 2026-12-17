import { createContext, useContext } from 'react'
import type {
  Case,
  CaseOverview,
  DashboardData,
  FocusArea,
  Pagination,
  QueueOp,
  StaffUser,
} from '../api'

export type NewOp = Pick<QueueOp, 'type' | 'caseId' | 'payload'>

export interface AppContextValue {
  /* authentication */
  user: StaffUser | null
  authenticated: boolean
  authLoading: boolean
  login: (email: string, password: string) => Promise<void>
  logout: () => Promise<void>

  /* data */
  dash: DashboardData
  /** ONE page of cases, exactly as the server returned it (already filtered and sorted). */
  cases: Case[]
  /** The server's paging for `cases`; null until the first response arrives. */
  pagination: Pagination | null
  /** Whole-caseload totals (not just this page); null until loaded. */
  overview: CaseOverview | null
  focusAreas: FocusArea[]
  /** Open tasks assigned to the signed-in person whose due date is before today (`GET /tasks`). Drives the sidebar badge and the bell. */
  overdueTasks: number
  /** Read the signed-in person's own profile again (name, title, permissions), after something changed it. */
  refreshUser: () => void
  /** Ask the server for `overdueTasks` again: call it after changing a task's status or due date. */
  refreshOverdue: () => void
  /** True only until the first page arrives. Later page changes use `fetching`. */
  loading: boolean
  /** True while any page is being fetched. The previous page stays in `cases` meanwhile. */
  fetching: boolean
  refreshCases: () => Promise<void>

  /* paging: the current page lives in the URL (?page=) */
  page: number
  setPage: (page: number) => void

  /* filters: sent to the server, which returns the matching page. Changing one goes back to page 1. */
  /** A focus area id, or 'All'. */
  cat: string
  setCat: (cat: string) => void
  loc: string
  setLoc: (loc: string) => void
  /** What the search box shows. The server is queried shortly after typing stops. */
  q: string
  setQ: (q: string) => void

  /* temporary compatibility for existing components */
  drafts: Record<string, string | undefined>
  setDraft: (caseId: string, text: string) => void
  clearDraft: (caseId: string) => void

  /* connectivity */
  online: boolean
  net: boolean
  toggleNet: () => void
  syncing: boolean
  queue: QueueOp[]
  enqueue: (op: NewOp) => void
  removeOp: (id: string) => void
  syncNow: () => void

  /* notifications */
  toast: { message: string; on: boolean }
  showToast: (message: string) => void
}

export const AppContext = createContext<AppContextValue | null>(null)

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext)

  if (!ctx) {
    throw new Error('useApp must be used inside <AppProvider>')
  }

  return ctx
}