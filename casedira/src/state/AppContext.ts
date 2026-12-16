import { createContext, useContext } from 'react'
import type {
  Action,
  AuthSession,
  Case,
  DashboardData,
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
  cases: Case[]
  actions: Action[]
  lateActions: Action[]
  loading: boolean
  refreshCases: () => Promise<void>

  /* filters */
  cat: string
  setCat: (cat: string) => void
  loc: string
  setLoc: (loc: string) => void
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