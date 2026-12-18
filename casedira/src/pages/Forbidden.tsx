import { useNavigate } from 'react-router-dom'
import Button from '../component/Button'
import EmptyState from '../component/EmptyState'
import { accessInWords } from '../abilities'
import type { Access } from '../permissions'
import { PATHS } from '../routes'

/**
 * Shown, in place of a screen, to a signed-in person whose permissions don't allow it. It says so
 * instead of silently redirecting, and names what is needed so they know what to ask a supervisor.
 */
export default function Forbidden({ access }: { access?: Access }) {
  const navigate = useNavigate()
  const needs = accessInWords(access, { keys: true })

  return (
    <EmptyState>
      <h2 className="text-2xl text-ink">You don't have access to this page</h2>
      <p className="my-3.5">
        Your account isn't allowed to open it. If you need it, ask a supervisor.
      </p>
      {needs && <p className="mb-3.5 text-xs">Needs: {needs}</p>}
      <Button variant="primary" onClick={() => navigate(PATHS.dashboard)}>
        Back to dashboard
      </Button>
    </EmptyState>
  )
}
