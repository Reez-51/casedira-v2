import type { ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import Button from '../component/Button'
import EmptyState from '../component/EmptyState'
import { PATHS } from '../routes'

/** Stand-in for modules that are not built yet (and for 404s / the signed-out screen). */
export default function Placeholder({
  title,
  children = (
    <>
      This module connects once the backend is ready.
      <br />
      The dashboard and case panel are fully working.
    </>
  ),
}: {
  title: string
  children?: ReactNode
}) {
  const navigate = useNavigate()
  return (
    <EmptyState>
      <h2 className="text-2xl text-ink">{title}</h2>
      <p className="my-3.5">{children}</p>
      <Button variant="primary" onClick={() => navigate(PATHS.home)}>
        Back to dashboard
      </Button>
    </EmptyState>
  )
}
