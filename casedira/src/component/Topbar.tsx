
import { Bell } from 'lucide-react'
import { useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { firstName } from '../format'
import { useDocumentEvent } from '../hooks/useDocumentEvent'
import { CASE_LIST_PATHS, PATHS } from '../routes'
import { useApp } from '../state/AppContext'
import Avatar from './Avatar'

function greeting() {
  const h = new Date().getHours()
  return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'
}

function initials(name: string) {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('')
}

export default function Topbar() {
  const {
    q,
    setQ,
    online,
    user,
    overdueTasks,
  } = useApp()

  const navigate = useNavigate()
  const { pathname } = useLocation()

  const [hello] = useState(greeting)
  const [popOpen, setPopOpen] = useState(false)

  const searchRef = useRef<HTMLInputElement>(null)
  const userRef = useRef<HTMLDivElement>(null)

  useDocumentEvent('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault()
      searchRef.current?.focus()
    }
  })

  useDocumentEvent(
    'click',
    (e) => {
      if (!userRef.current?.contains(e.target as Node)) {
        setPopOpen(false)
      }
    },
    popOpen,
  )

  const onSearch = (value: string) => {
    setQ(value)

    if (!CASE_LIST_PATHS.includes(pathname)) {
      navigate(PATHS.dashboard)
    }
  }

  const status = online ? 'Online' : 'Offline'
  const dot = online ? 'bg-green-500' : 'bg-bad'

  const fullName = user?.full_name || 'Staff member'
  // The greeting uses the first name only; the full name stays in the user menu and everywhere else.
  const greetingName = firstName(user?.full_name, fullName)
  const staffRole = user?.title || user?.role || 'CaseDira staff'

  return (
    // On a phone held upright (`narrow`) the top bar is three rows: the greeting with the bell at the right
    // edge (the greeting takes the leftover width, `min-w-0` lets a long name wrap instead of pushing the bell
    // off), the profile under it on the left, then the search. Wider than that, the single row is unchanged.
    <header className="flex flex-wrap items-center gap-3.5 rounded-[20px] border border-line bg-surface px-5 py-3 shadow-[0_4px_18px_rgba(0,0,0,0.05)]">
      <div className="narrow:min-w-0 narrow:flex-1">
        <div className="text-[19px] text-mute">
          {hello},{' '}
          <b className="font-semibold text-ink">{greetingName}</b>
        </div>

        <div className="mt-0.5 text-sm text-mute">
          {staffRole}
        </div>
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

      {/* The bell is the overdue-task alert: the number is "my open tasks due before today" (GET /tasks). */}
      <Link
        to={PATHS.tasks}
        className="relative grid size-[46px] place-items-center rounded-full bg-brand-soft text-brand"
        aria-label={
          overdueTasks > 0
            ? `Tasks: ${overdueTasks} overdue`
            : 'Tasks: none overdue'
        }
      >
        <Bell aria-hidden="true" size={20} />
        {overdueTasks > 0 && (
          <span
            aria-hidden="true"
            className="absolute -top-1 -right-1 min-w-5 rounded-full bg-bad px-1.5 text-center text-xs font-semibold text-white"
          >
            {overdueTasks > 99 ? '99+' : overdueTasks}
          </span>
        )}
      </Link>

      <div ref={userRef} className="relative narrow:basis-full">
        <button
          type="button"
          className="flex items-center gap-2.5 text-left"
          aria-haspopup="true"
          aria-expanded={popOpen}
          onClick={() => setPopOpen((open) => !open)}
        >
          <Avatar>{initials(fullName) || 'ST'}</Avatar>

          <span>
            <b>{fullName}</b>

            <small className="flex items-center gap-1.5 text-mute">
              <span className={`size-2 rounded-full ${dot}`} />
              {status}
            </small>
          </span>
        </button>

        {popOpen && (
          <div
            role="menu"
            className="absolute top-14 right-0 z-10 min-w-[220px] narrow:right-auto narrow:left-0 rounded-[14px] border border-line bg-surface p-1.5 shadow-[0_10px_30px_rgba(0,0,0,0.18)]"
          >
            <div className="border-b border-line px-3 py-2.5">
              <p className="font-medium text-ink">{fullName}</p>
              <p className="mt-0.5 break-all text-xs text-mute">
                {user?.email}
              </p>
              <p className="mt-1 text-xs text-mute">{staffRole}</p>
            </div>

            <button
              type="button"
              role="menuitem"
              className="block w-full rounded-lg px-3 py-2.5 text-left text-ink hover:bg-soft"
              onClick={() => {
                setPopOpen(false)
                navigate(PATHS.settings)
              }}
            >
              Settings
            </button>

            <button
              type="button"
              role="menuitem"
              className="block w-full rounded-lg px-3 py-2.5 text-left text-ink hover:bg-soft"
              onClick={() => {
                setPopOpen(false)
                navigate(PATHS.logout)
              }}
            >
              Sign out
            </button>
          </div>
        )}
      </div>
    </header>
  )
}
