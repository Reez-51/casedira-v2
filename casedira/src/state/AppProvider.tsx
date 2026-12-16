import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'

import {
  api,
  type Action,
  type Case,
  type DashboardData,
  type QueueOp,
  type StaffUser,
} from '../api'

import {
  AppContext,
  type AppContextValue,
  type NewOp,
} from './AppContext'

const NO_DATA: DashboardData = {
  summary: 'Your case dashboard will appear here.',
}

export function AppProvider({ children }: { children: ReactNode }) {
  /* ===== AUTHENTICATION ===== */

  const [user, setUser] = useState<StaffUser | null>(null)
  const [authLoading, setAuthLoading] = useState(true)

  /* ===== APPLICATION DATA ===== */

  const [dash, setDash] = useState<DashboardData>(NO_DATA)
  const [cases, setCases] = useState<Case[]>([])
  const [actions] = useState<Action[]>([])
  const [loading, setLoading] = useState(true)

  /* ===== FILTERS ===== */

  const [cat, setCat] = useState('All')
  const [loc, setLoc] = useState('All areas')
  const [q, setQ] = useState('')

  /* ===== TEMPORARY DRAFT STORAGE ===== */

  const [drafts, setDrafts] = useState<
    Record<string, string | undefined>
  >({})

  /* ===== CONNECTIVITY ===== */

  const [browserOnline, setBrowserOnline] = useState(
    () => navigator.onLine,
  )

  const [net, setNet] = useState(true)
  const online = net && browserOnline

  /* ===== TOAST ===== */

  const [toast, setToast] = useState({
    message: '',
    on: false,
  })

  const toastTimer = useRef<number | undefined>(undefined)

  const showToast = useCallback((message: string) => {
    window.clearTimeout(toastTimer.current)

    setToast({
      message,
      on: true,
    })

    toastTimer.current = window.setTimeout(() => {
      setToast((current) => ({
        ...current,
        on: false,
      }))
    }, 3000)
  }, [])

  useEffect(() => {
    return () => {
      window.clearTimeout(toastTimer.current)
    }
  }, [])

  /* ===== LOAD CASES ===== */

  const fetchCases = useCallback(async () => {
    setLoading(true)

    try {
      const result = await api.cases()

      setCases(result)

      setDash({
        active: result.filter((item) => item.status === 'Open').length,
        completed: result.filter((item) => item.status === 'Closed').length,
        pending: result.filter((item) => item.status === 'On hold').length,
        summary: 'Case information loaded from the CaseDira server.',
      })
    } catch (error) {
      showToast(
        error instanceof Error
          ? error.message
          : 'Unable to load cases.',
      )

      throw error
    } finally {
      setLoading(false)
    }
  }, [showToast])

  const refreshCases = useCallback(async () => {
    if (!user) return

    await fetchCases()
  }, [user, fetchCases])

  /* ===== LOGIN ===== */

  const login = useCallback(
    async (email: string, password: string) => {
      setAuthLoading(true)

      try {
        const session = await api.login(email, password)

        setUser(session.user)

        await fetchCases()

        showToast(`Welcome, ${session.user.full_name}.`)
      } catch (error) {
        setUser(null)
        setCases([])
        setDash(NO_DATA)

        showToast(
          error instanceof Error
            ? error.message
            : 'Sign-in failed. Please try again.',
        )

        throw error
      } finally {
        setAuthLoading(false)
      }
    },
    [fetchCases, showToast],
  )

  /* ===== LOGOUT ===== */

  const logout = useCallback(async () => {
    try {
      await api.logout()
    } finally {
      setUser(null)
      setCases([])
      setDash(NO_DATA)
      setDrafts({})
      setCat('All')
      setLoc('All areas')
      setQ('')
      setLoading(false)
    }
  }, [])

  /* ===== RESTORE EXISTING SESSION ===== */

  useEffect(() => {
    let cancelled = false

    async function restore() {
      try {
        const session = await api.restoreSession()

        if (cancelled) return

        if (!session) {
          setUser(null)
          setCases([])
          setLoading(false)
          return
        }

        setUser(session.user)

        const result = await api.cases()

        if (cancelled) return

        setCases(result)

        setDash({
          active: result.filter((item) => item.status === 'Open').length,
          completed: result.filter((item) => item.status === 'Closed').length,
          pending: result.filter((item) => item.status === 'On hold').length,
          summary: 'Case information loaded from the CaseDira server.',
        })
      } catch (error) {
        if (!cancelled) {
          setUser(null)
          setCases([])
          showToast(
            error instanceof Error
              ? error.message
              : 'Could not restore your session.',
          )
        }
      } finally {
        if (!cancelled) {
          setAuthLoading(false)
          setLoading(false)
        }
      }
    }

    void restore()

    return () => {
      cancelled = true
    }
  }, [showToast])

  /* ===== DRAFTS ===== */

  const setDraft = useCallback(
    (caseId: string, text: string) => {
      setDrafts((current) => ({
        ...current,
        [caseId]: text,
      }))
    },
    [],
  )

  const clearDraft = useCallback((caseId: string) => {
    setDrafts((current) => {
      const updated = { ...current }
      delete updated[caseId]
      return updated
    })
  }, [])

  /* ===== CONNECTIVITY ===== */

  useEffect(() => {
    const goOnline = () => setBrowserOnline(true)
    const goOffline = () => setBrowserOnline(false)

    window.addEventListener('online', goOnline)
    window.addEventListener('offline', goOffline)

    return () => {
      window.removeEventListener('online', goOnline)
      window.removeEventListener('offline', goOffline)
    }
  }, [])

  const toggleNet = useCallback(() => {
    setNet((current) => !current)
  }, [])

  /* ===== DISABLED LEGACY OFFLINE QUEUE ===== */

  const queue: QueueOp[] = []

  const enqueue = useCallback(
    (_op: NewOp) => {
      showToast(
        'Offline follow-up saving is not connected to the backend yet.',
      )
    },
    [showToast],
  )

  const removeOp = useCallback((_id: string) => {
    // No server-backed offline queue is currently available.
  }, [])

  const syncNow = useCallback(() => {
    showToast(
      'Offline synchronisation is not yet supported by the backend.',
    )
  }, [showToast])

  /* ===== DERIVED DATA ===== */

  const lateActions = useMemo(
    () => actions.filter((action) => action.late),
    [actions],
  )

  /* ===== CONTEXT VALUE ===== */

  const value = useMemo<AppContextValue>(
    () => ({
      /* authentication */
      user,
      authenticated: Boolean(user),
      authLoading,
      login,
      logout,

      /* data */
      dash,
      cases,
      actions,
      lateActions,
      loading,
      refreshCases,

      /* filters */
      cat,
      setCat,
      loc,
      setLoc,
      q,
      setQ,

      /* drafts */
      drafts,
      setDraft,
      clearDraft,

      /* connectivity */
      online,
      net,
      toggleNet,
      syncing: false,
      queue,
      enqueue,
      removeOp,
      syncNow,

      /* notifications */
      toast,
      showToast,
    }),
    [
      user,
      authLoading,
      login,
      logout,
      dash,
      cases,
      actions,
      lateActions,
      loading,
      refreshCases,
      cat,
      loc,
      q,
      drafts,
      setDraft,
      clearDraft,
      online,
      net,
      toggleNet,
      enqueue,
      removeOp,
      syncNow,
      toast,
      showToast,
    ],
  )

  return (
    <AppContext.Provider value={value}>
      {children}
    </AppContext.Provider>
  )
}