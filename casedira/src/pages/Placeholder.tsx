import type { ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import Button from '../component/Button'
import EmptyState from '../component/EmptyState'
import { PATHS } from '../routes'

const BACK_TO_DASHBOARD = { to: PATHS.dashboard, label: 'Back to dashboard' }

/**
 * Stand-in for screens that are not built yet. `back` is the button underneath: the dashboard by
 * default, or `null` for none (the public forms, which have no dashboard to go back to).
 */
export default function Placeholder({
  title,
  children = (
    <>
      This module connects once the backend is ready.
      <br />
      The dashboard and case panel are fully working.
    </>
  ),
  back = BACK_TO_DASHBOARD,
}: {
  title: string
  children?: ReactNode
  back?: { to: string; label: string } | null
}) {
  const navigate = useNavigate()
  return (
    <EmptyState>
      <h2 className="text-2xl text-ink">{title}</h2>
      <p className="my-3.5">{children}</p>
      {back && (
        <Button variant="primary" onClick={() => navigate(back.to)}>
          {back.label}
        </Button>
      )}
    </EmptyState>
  )
}
