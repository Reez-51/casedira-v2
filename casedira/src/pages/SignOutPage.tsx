import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { PATHS } from '../routes'
import { useApp } from '../state/AppContext'

export default function SignOutPage() {
  const { logout } = useApp()
  const navigate = useNavigate()
  const [working, setWorking] = useState(false)
  const [error, setError] = useState('')

  async function handleLogout() {
    setWorking(true)
    setError('')

    try {
      await logout()
      navigate(PATHS.login, { replace: true })
    } catch {
      setError('Sign-out could not be completed. Please try again.')
      setWorking(false)
    }
  }

  return (
    <div className="rounded-xl bg-white p-8">
      <h1 className="text-xl font-semibold text-gray-900">
        Sign out
      </h1>

      <p className="mt-2 text-sm text-gray-500">
        Are you sure you want to end your staff session?
      </p>

      {error && (
        <p role="alert" className="mt-4 text-sm text-red-600">
          {error}
        </p>
      )}

      <button
        type="button"
        onClick={handleLogout}
        disabled={working}
        className="mt-6 rounded-lg bg-danger px-5 py-3 text-sm font-semibold text-white transition-colors duration-150 enabled:hover:bg-danger-2 enabled:active:bg-danger-3 disabled:opacity-60"
      >
        {working ? 'Signing out...' : 'Confirm sign out'}
      </button>
    </div>
  )
}
