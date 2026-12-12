import { useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useApp } from '../state/AppContext'
import Avatar from './Avatar'

const AREAS = ['All areas', 'Kilifi', 'Riverside', 'Kisumu', 'Nakuru']
// Routes that show the case list. Typing in search from anywhere else jumps back to it.
const CASE_LIST_PATHS = ['/', '/cases', '/follow-ups']

function greeting() {
  const h = new Date().getHours()
  return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'
}

export default function Topbar() {
  const { q, setQ, loc, setLoc, online, net, syncing, toggleNet, showToast } = useApp()
  const navigate = useNavigate()
  const { pathname } = useLocation()

  const [hello] = useState(greeting)
  const [popOpen, setPopOpen] = useState(false)
  const searchRef = useRef<HTMLInputElement>(null)
  const userRef = useRef<HTMLDivElement>(null)

  // Ctrl/Cmd + K focuses the search box.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        searchRef.current?.focus()
      }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [])

  // Clicking anywhere outside the user chip closes its menu.
  useEffect(() => {
    if (!popOpen) return
    const onClick = (e: MouseEvent) => {
      if (!userRef.current?.contains(e.target as Node)) setPopOpen(false)
    }
    document.addEventListener('click', onClick)
    return () => document.removeEventListener('click', onClick)
  }, [popOpen])

  const onSearch = (value: string) => {
    setQ(value)
    if (!CASE_LIST_PATHS.includes(pathname)) navigate('/')
  }

  const flipNet = () => {
    toggleNet()
    setPopOpen(false)
  }

  const status = !online ? 'Offline' : syncing ? 'Syncing…' : 'Online'
  const dot = !online ? 'bg-bad' : syncing ? 'bg-amber-500' : 'bg-green-500'

  return (
    <header className="flex flex-wrap items-center gap-3.5 rounded-[20px] border border-line bg-surface px-5 py-3 shadow-[0_4px_18px_rgba(0,0,0,0.05)]">
      <div>
        <div className="text-[19px] text-mute">
          {hello}, <b className="font-semibold text-ink">Chibuike</b>
        </div>
        <select
          className="mt-0.5 block p-0 text-sm text-mute"
          aria-label="Area"
          value={loc}
          onChange={(e) => setLoc(e.target.value)}
        >
          {AREAS.map((a) => (
            <option key={a}>{a}</option>
          ))}
        </select>
      </div>

      <label className="ml-auto flex min-w-[200px] max-w-[460px] flex-1 items-center gap-2 rounded-full bg-soft px-4 focus-within:ring-2 focus-within:ring-brand/40 phone:order-5 phone:m-0 phone:max-w-none phone:basis-full">
        <span aria-hidden="true">⌕</span>
        <input
          ref={searchRef}
          className="min-w-0 flex-1 bg-transparent py-[11px] outline-hidden"
          placeholder="Search cases, people, documents"
          aria-label="Search"
          value={q}
          onChange={(e) => onSearch(e.target.value)}
        />
        <kbd className="rounded-[5px] border border-line px-1.5 font-sans text-xs text-mute phone:hidden">
          Ctrl K
        </kbd>
      </label>

      <button
        type="button"
        className="relative size-[46px] rounded-full bg-brand-soft text-lg text-brand"
        aria-label="Notifications"
        onClick={() => showToast('2 follow-ups are overdue')}
      >
        ♪
        <b className="absolute top-1.5 right-1.5 rounded-full bg-bad px-[5px] text-[11px] text-white">
          2
        </b>
      </button>

      <div ref={userRef} className="relative">
        <button
          type="button"
          className="flex items-center gap-2.5 text-left"
          aria-haspopup="true"
          aria-expanded={popOpen}
          onClick={() => setPopOpen((o) => !o)}
        >
          <Avatar>FG</Avatar>
          <span>
            <b>Forge Group</b>
            <small className="flex items-center gap-1.5 text-mute">
              <span className={`size-2 rounded-full ${dot}`} />
              {status}
            </small>
          </span>
        </button>
        {popOpen && (
          <div
            role="menu"
            className="absolute top-14 right-0 z-10 min-w-[200px] rounded-[14px] border border-line bg-surface p-1.5 shadow-[0_10px_30px_rgba(0,0,0,0.18)]"
          >
            <button
              type="button"
              role="menuitem"
              className="block w-full rounded-lg px-3 py-2.5 text-left text-ink hover:bg-soft"
              onClick={flipNet}
            >
              {net ? 'Simulate offline' : 'Go back online'}
            </button>
          </div>
        )}
      </div>
    </header>
  )
}
