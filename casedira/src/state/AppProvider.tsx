import {
  startTransition,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'

import {
  api,
  type Case,
  type CaseFilters,
  type CaseOverview,
  type DashboardData,
  type FocusArea,
  type Pagination,
  type QueueOp,
  type StaffUser,
} from '../api'

import { lastPage } from '../pagination'
import { useUrlParams } from '../url'

import {
  AppContext,
  type AppContextValue,
  type NewOp,
} from './AppContext'

import { MIN_SEARCH_LENGTH, PAGE_SIZE, caseListParams } from './caseListParams'

const NO_DATA: DashboardData = {
  summary: 'Your case dashboard will appear here.',
}

/** One page of cases as the server sent it, with the paging that goes with it. */
const NO_LIST: { cases: Case[]; pagination: Pagination | null } = {
  cases: [],
  pagination: null,
}

/** The offline queue is switched off, so it is always empty. A module constant keeps its identity
 *  stable: a fresh `[]` per render would defeat the memoised context value. */
const NO_QUEUE: QueueOp[] = []

/** How long typing must pause before the server is asked to search. */
const SEARCH_DELAY_MS = 300

export function AppProvider({ children }: { children: ReactNode }) {
  /* ===== AUTHENTICATION ===== */

  const [user, setUser] = useState<StaffUser | null>(null)
  const [authLoading, setAuthLoading] = useState(true)

  /* ===== APPLICATION DATA ===== */

  const [list, setList] = useState(NO_LIST)
  const [overview, setOverview] = useState<CaseOverview | null>(null)
  const [focusAreas, setFocusAreas] = useState<FocusArea[]>([])
  const [overdueTasks, setOverdueTasks] = useState(0)
  const [overdueReload, setOverdueReload] = useState(0)

  /* ===== PAGE (lives in the URL) ===== */

  const [{ page }, setUrlParams] = useUrlParams(caseListParams)

  const setPage = useCallback(
    (next: number) => setUrlParams({ page: next }),
    [setUrlParams],
  )

  /* ===== FILTERS (sent to the server; a change goes back to page 1) ===== */

  const [catValue, setCatValue] = useState('All')
  const [loc, setLoc] = useState('All areas')
  const [q, setQValue] = useState('')
  const [appliedQ, setAppliedQ] = useState('')
  const searchTimer = useRef<number | undefined>(undefined)

  // A filter change and "back to page 1" must render together, or the server is first asked for
  // the new filter on the OLD page (a wasted request, e.g. ?q=land&page=3). The router applies
  // its URL change inside a transition, so the filter is set in one too. If that ever stops
  // being true the cost is one extra request; the list stays correct because stale replies are
  // ignored (see LOAD CASES).
  const setCat = useCallback(
    (value: string) => {
      startTransition(() => setCatValue(value))
      setUrlParams({ page: 1 }, { replace: true })
    },
    [setUrlParams],
  )

  const setQ = useCallback(
    (value: string) => {
      // The box updates at once; the server is asked once typing pauses.
      setQValue(value)
      window.clearTimeout(searchTimer.current)

      searchTimer.current = window.setTimeout(() => {
        startTransition(() => setAppliedQ(value.trim()))
        setUrlParams({ page: 1 }, { replace: true })
      }, SEARCH_DELAY_MS)
    },
    [setUrlParams],
  )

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
      window.clearTimeout(searchTimer.current)
    }
  }, [])

  /* ===== LOAD CASES (one server page at a time) ===== */

  // Bumped by refreshCases() to fetch the current page and the totals again.
  const [reloadKey, setReloadKey] = useState(0)

  // Everything the server needs to pick the page. Search, category and sort are the server's
  // job: re-filtering or re-sorting one page in the browser would give wrong pages and totals.
  const filters = useMemo<CaseFilters>(
    () => ({
      page,
      limit: PAGE_SIZE,
      q: appliedQ.length >= MIN_SEARCH_LENGTH ? appliedQ : undefined,
      focus_area_id: catValue === 'All' ? undefined : catValue,
      sort: 'priority',
    }),
    [page, appliedQ, catValue],
  )

  // The query the shown page answers. "Fetching" is simply "the shown page isn't for the
  // current query yet", so it is derived and no effect has to set it.
  const queryKey = `${reloadKey}:${JSON.stringify(filters)}`
  const [settledKey, setSettledKey] = useState<string | null>(null)
  const fetching = Boolean(user) && settledKey !== queryKey
  const loading = fetching && list.pagination === null

  useEffect(() => {
    if (!user) return

    let cancelled = false

    api.casesPage(filters).then(
      ({ cases, pagination }) => {
        if (cancelled) return

        // A stale link (?page=99) or a result that shrank: go to the real last page.
        // The page isn't shown; the new URL triggers the right fetch.
        const last = lastPage(pagination)
        if (page > last) {
          setUrlParams({ page: last }, { replace: true })
          return
        }

        setList({ cases, pagination })
        setSettledKey(queryKey)
      },
      (error: unknown) => {
        if (cancelled) return

        // Keep showing the previous page; just say what went wrong.
        showToast(
          error instanceof Error ? error.message : 'Unable to load cases.',
        )
        setSettledKey(queryKey)
      },
    )

    return () => {
      cancelled = true
    }
  }, [user, filters, page, queryKey, setUrlParams, showToast])

  // Whole-caseload numbers and the category list don't depend on the page, so they load once
  // per sign-in (and on refresh). A failure here is silent: the list's own error already toasts.
  useEffect(() => {
    if (!user) return

    let cancelled = false

    api.caseOverview().then(
      (result) => {
        if (!cancelled) setOverview(result)
      },
      () => {},
    )

    api.focusAreas().then(
      (result) => {
        if (!cancelled) setFocusAreas(result)
      },
      () => {},
    )

    return () => {
      cancelled = true
    }
  }, [user, reloadKey])

  const refreshCases = useCallback(async () => {
    setReloadKey((key) => key + 1)
  }, [])

  // The overdue count is "my open tasks due before today" from GET /tasks. A failure keeps the
  // last number (the badge is a hint, and field workers are offline a lot).
  useEffect(() => {
    if (!user) return

    let cancelled = false

    api.overdueTaskCount().then(
      (count) => {
        if (!cancelled) setOverdueTasks(count)
      },
      () => {},
    )

    return () => {
      cancelled = true
    }
  }, [user, reloadKey, overdueReload])

  const refreshOverdue = useCallback(() => setOverdueReload((n) => n + 1), [])

  // After a person edits their OWN name or title, the top bar must show it. A failure keeps what is shown.
  const refreshUser = useCallback(() => {
    api.me().then(
      (next) => setUser(next),
      () => {},
    )
  }, [])

  /* ===== LOGIN ===== */

  const login = useCallback(
    async (email: string, password: string) => {
      setAuthLoading(true)

      try {
        const session = await api.login(email, password)

        // Setting the user is what starts loading the cases (see the effect above).
        setUser(session.user)

        showToast(`Welcome, ${session.user.full_name}.`)
      } catch (error) {
        setUser(null)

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
    [showToast],
  )

  /* ===== LOGOUT ===== */

  const logout = useCallback(async () => {
    try {
      await api.logout()
    } finally {
      window.clearTimeout(searchTimer.current)

      setUser(null)
      setList(NO_LIST)
      setSettledKey(null)
      setOverview(null)
      setOverdueTasks(0)
      setFocusAreas([])
      setDrafts({})
      setCatValue('All')
      setLoc('All areas')
      setQValue('')
      setAppliedQ('')
    }
  }, [])

  /* ===== RESTORE EXISTING SESSION ===== */

  useEffect(() => {
    let cancelled = false

    async function restore() {
      try {
        const session = await api.restoreSession()

        if (cancelled) return

        // With a user set, the cases load by themselves (see LOAD CASES).
        setUser(session ? session.user : null)
      } catch (error) {
        if (!cancelled) {
          setUser(null)
          showToast(
            error instanceof Error
              ? error.message
              : 'Could not restore your session.',
          )
        }
      } finally {
        if (!cancelled) {
          setAuthLoading(false)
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

  const dash = useMemo<DashboardData>(
    () =>
      overview
        ? {
            active: overview.open,
            completed: overview.closed,
            pending: overview.onHold,
            summary: 'Case information loaded from the CaseDira server.',
          }
        : NO_DATA,
    [overview],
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
      cases: list.cases,
      pagination: list.pagination,
      overview,
      focusAreas,
      overdueTasks,
      refreshOverdue,
      refreshUser,
      loading,
      fetching,
      refreshCases,

      /* paging */
      page,
      setPage,

      /* filters */
      cat: catValue,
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
      queue: NO_QUEUE,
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
      list,
      overview,
      focusAreas,
      overdueTasks,
      refreshOverdue,
      refreshUser,
      loading,
      fetching,
      refreshCases,
      page,
      setPage,
      catValue,
      setCat,
      loc,
      q,
      setQ,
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