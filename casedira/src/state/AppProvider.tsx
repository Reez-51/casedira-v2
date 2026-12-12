import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { api, type Action, type Case, type DashboardData, type QueueOp } from '../api'
import { uid } from '../utils'
import { AppContext, type AppContextValue, type NewOp } from './AppContext'

/* ===== OFFLINE QUEUE =====
   Writes made offline (or failing on a weak connection) are stored on the device as ops:
   {id (client UUID), type:'followup', caseId, payload, createdAt, attempts, state:'pending'|'failed'}.
   On reconnect they are sent in order to POST /sync; failures stay visible as "Needs review". */
const QKEY = 'nm_queue_v1'
const CKEY = 'nm_cache_v1'

const NO_DATA: DashboardData = {
  summary: 'No saved data yet. Connect once to load your cases.',
}

function loadQueue(): QueueOp[] {
  try {
    return JSON.parse(localStorage.getItem(QKEY) || '[]')
  } catch {
    return []
  }
}

function saveQueue(queue: QueueOp[]) {
  try {
    localStorage.setItem(QKEY, JSON.stringify(queue))
  } catch {
    /* storage full or blocked: the queue just lives in memory */
  }
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [dash, setDash] = useState<DashboardData | null>(null)
  const [cases, setCases] = useState<Case[]>([])
  const [actions, setActions] = useState<Action[]>([])
  const [loading, setLoading] = useState(true)

  const [cat, setCat] = useState('All')
  const [loc, setLoc] = useState('All areas')
  const [q, setQ] = useState('')

  const [drafts, setDrafts] = useState<Record<string, string | undefined>>({})

  const [net, setNet] = useState(true) // the "simulate offline" switch
  const [browserOnline, setBrowserOnline] = useState(() => navigator.onLine)
  const [syncing, setSyncing] = useState(false)
  const [queue, setQueue] = useState<QueueOp[]>(loadQueue)
  const online = net && browserOnline

  const [toast, setToast] = useState({ message: '', on: false })

  const lateActions = useMemo(() => actions.filter((a) => a.late), [actions])

  // Timers started below; both are cancelled together when the provider unmounts.
  const toastTimer = useRef<number | undefined>(undefined)
  const retryTimer = useRef<number | undefined>(undefined)
  useEffect(
    () => () => {
      window.clearTimeout(toastTimer.current)
      window.clearTimeout(retryTimer.current)
    },
    [],
  )

  /* ----- toast ----- */
  const showToast = useCallback((message: string) => {
    window.clearTimeout(toastTimer.current)
    setToast({ message, on: true })
    toastTimer.current = window.setTimeout(() => setToast((t) => ({ ...t, on: false })), 2400)
  }, [])

  /* ----- queue ----- */
  // The ref always holds the newest queue so sync() can read it right after an update.
  const queueRef = useRef(queue)
  const updateQueue = useCallback((fn: (ops: QueueOp[]) => QueueOp[]) => {
    const next = fn(queueRef.current)
    queueRef.current = next
    setQueue(next)
    saveQueue(next)
  }, [])

  const enqueue = useCallback(
    (op: NewOp) => {
      updateQueue((ops) => [
        ...ops,
        { id: uid(), createdAt: new Date().toISOString(), attempts: 0, state: 'pending', ...op },
      ])
    },
    [updateQueue],
  )

  const removeOp = useCallback(
    (id: string) => updateQueue((ops) => ops.filter((o) => o.id !== id)),
    [updateQueue],
  )

  /* ----- sync ----- */
  const syncingRef = useRef(false)
  const syncRef = useRef<() => Promise<void>>(async () => {})

  const sync = useCallback(async () => {
    const pending = queueRef.current.filter((o) => o.state === 'pending')
    if (syncingRef.current || !online || !pending.length) return
    syncingRef.current = true
    setSyncing(true)
    let ok = true
    try {
      const { results } = await api.sync(pending)
      const byId = new Map(results.map((r) => [r.id, r]))
      updateQueue((ops) =>
        ops.flatMap((o): QueueOp[] => {
          const r = byId.get(o.id)
          if (!r) return [o]
          if (r.status === 'ok') return []
          ok = false
          return [{ ...o, state: 'failed', reason: r.reason || 'Rejected by the server' }]
        }),
      )
      showToast(ok ? 'Synced. Everything is up to date.' : 'Synced. Some items need review.')
    } catch {
      updateQueue((ops) =>
        ops.map((o) => (o.state === 'pending' ? { ...o, attempts: o.attempts + 1 } : o)),
      )
      // back off: 4s, 8s, 16s, 32s -> capped at 30s
      const attempts = queueRef.current[0]?.attempts ?? 1
      const delay = Math.min(30000, 2000 * 2 ** Math.min(attempts, 4))
      window.clearTimeout(retryTimer.current)
      retryTimer.current = window.setTimeout(() => void syncRef.current(), delay)
    } finally {
      syncingRef.current = false
      setSyncing(false)
    }
  }, [online, updateQueue, showToast])

  // `sync` changes identity whenever `online` flips, so this also fires when signal returns.
  useEffect(() => {
    syncRef.current = sync
    const id = window.setTimeout(() => void sync(), 0)
    return () => window.clearTimeout(id)
  }, [sync])

  const syncNow = useCallback(() => {
    updateQueue((ops) => ops.map((o) => (o.state === 'failed' ? { ...o, state: 'pending' } : o)))
    void sync()
  }, [updateQueue, sync])

  /* ----- connectivity ----- */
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

  const toggleNet = useCallback(() => setNet((n) => !n), [])

  /* ----- initial load (falls back to the last cached copy) ----- */
  useEffect(() => {
    let cancelled = false
    const apply = ([d, c, a]: [DashboardData, Case[], Action[]]) => {
      setDash(d)
      setCases(c)
      setActions(a)
    }
    ;(async () => {
      try {
        const data = await Promise.all([api.dash(), api.cases(), api.actions()])
        if (cancelled) return
        apply(data)
        try {
          localStorage.setItem(CKEY, JSON.stringify(data))
        } catch {
          /* cache is best-effort */
        }
      } catch {
        if (cancelled) return
        try {
          apply(JSON.parse(localStorage.getItem(CKEY) ?? 'null'))
        } catch {
          /* nothing cached yet */
        }
        showToast('Could not reach the server. Showing saved data.')
      }
      if (!cancelled) setLoading(false)
    })()
    return () => {
      cancelled = true
    }
  }, [showToast])

  /* ----- drafts ----- */
  const setDraft = useCallback(
    (caseId: string, text: string) => setDrafts((d) => ({ ...d, [caseId]: text })),
    [],
  )
  const clearDraft = useCallback(
    (caseId: string) =>
      setDrafts((d) => {
        const rest = { ...d }
        delete rest[caseId]
        return rest
      }),
    [],
  )

  const value = useMemo<AppContextValue>(
    () => ({
      dash: dash ?? NO_DATA,
      cases,
      actions,
      lateActions,
      loading,
      cat,
      setCat,
      loc,
      setLoc,
      q,
      setQ,
      drafts,
      setDraft,
      clearDraft,
      online,
      net,
      toggleNet,
      syncing,
      queue,
      enqueue,
      removeOp,
      syncNow,
      toast,
      showToast,
    }),
    [
      dash, cases, actions, lateActions, loading, cat, loc, q, drafts, setDraft, clearDraft,
      online, net, toggleNet, syncing, queue, enqueue, removeOp, syncNow, toast, showToast,
    ],
  )

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>
}
