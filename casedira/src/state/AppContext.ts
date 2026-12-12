import { createContext, useContext } from 'react'
import type { Action, Case, DashboardData, QueueOp } from '../api'

export type NewOp = Pick<QueueOp, 'type' | 'caseId' | 'payload'>

export interface AppContextValue {
  /* data */
  dash: DashboardData
  cases: Case[]
  actions: Action[]
  /** `actions` that are overdue. The one source for every "overdue" badge and message. */
  lateActions: Action[]
  loading: boolean

  /* filters shared by the top bar and the dashboard */
  cat: string
  setCat: (cat: string) => void
  loc: string
  setLoc: (loc: string) => void
  q: string
  setQ: (q: string) => void

  /* follow-up drafts, keyed by case id. `undefined` = no draft open */
  drafts: Record<string, string | undefined>
  setDraft: (caseId: string, text: string) => void
  clearDraft: (caseId: string) => void

  /* connectivity + offline queue */
  online: boolean
  net: boolean
  toggleNet: () => void
  syncing: boolean
  queue: QueueOp[]
  enqueue: (op: NewOp) => void
  removeOp: (id: string) => void
  syncNow: () => void

  /* toast */
  toast: { message: string; on: boolean }
  showToast: (message: string) => void
}

export const AppContext = createContext<AppContextValue | null>(null)

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext)
  if (!ctx) throw new Error('useApp must be used inside <AppProvider>')
  return ctx
}
