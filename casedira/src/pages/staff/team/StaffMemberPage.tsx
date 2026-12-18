import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import EmptyState from '../../../component/EmptyState'
import { ErrorState, LoadingState } from '../../../component/feedback/StateViews'
import PageHeader from '../../../component/PageHeader'
import { roleLabel } from '../../../forms/staff'
import { isApiError } from '../../../http'
import { useResource } from '../../../hooks/useResource'
import { PATHS } from '../../../routes'
import type { StaffMember } from '../../../services/staff'
import { staffApi } from '../../../services/staffApi'
import { useCan } from '../../../state/useCan'
import { linkButtonClass } from './linkStyles'
import MemberProfile from './member/MemberProfile'

/*
 * `/staff/:staffId`: one person (`GET /staff/{id}`: needs view_staff, except that anyone may read
 * their own). The router has already checked the id looks like an id and that this person may open
 * the page; the server decides everything else, and its 404 / 403 are shown as words here.
 */

type Loaded = { kind: 'found'; member: StaffMember } | { kind: 'missing' } | { kind: 'refused'; message: string }

async function load(id: string, signal: AbortSignal): Promise<Loaded> {
  try {
    return { kind: 'found', member: await staffApi.get(id, signal) }
  } catch (error) {
    if (isApiError(error) && error.status === 404) return { kind: 'missing' }
    if (isApiError(error) && error.status === 403) return { kind: 'refused', message: error.message }
    throw error
  }
}

export default function StaffMemberPage() {
  const { staffId = '' } = useParams()
  const can = useCan()
  const mayViewStaff = can({ all: ['view_staff'] })
  const back = mayViewStaff ? { to: PATHS.staff, label: 'Back to staff' } : { to: PATHS.dashboard, label: 'Back to dashboard' }
  const backLink = (
    <Link to={back.to} className={linkButtonClass()}>
      {back.label}
    </Link>
  )

  const { data, error, loading, reload } = useResource(`staff-member:${staffId}`, (signal) => load(staffId, signal))

  // A change answers with the new person: show it at once, then read the server's copy. The shown copy
  // is only used while the data it was based on is still the latest (a newer read replaces it).
  const [patched, setPatched] = useState<{ base: Loaded; member: StaffMember } | null>(null)
  const changed = (next?: StaffMember) => {
    if (data && next) setPatched({ base: data, member: next })
    reload()
  }

  if (!data) {
    return (
      <>
        <PageHeader title="Staff member" actions={backLink} />
        {loading ? <LoadingState label="Loading this person…" /> : <ErrorState message={error ?? 'This person could not be loaded.'} onRetry={reload} />}
      </>
    )
  }

  if (data.kind === 'missing') {
    return (
      <>
        <PageHeader title="Person not found" actions={backLink} />
        <EmptyState>
          <p>There is nobody with this link. They may have been removed, or the link is wrong.</p>
          <Link to={back.to} className={`mt-3 ${linkButtonClass('primary')}`}>
            {back.label}
          </Link>
        </EmptyState>
      </>
    )
  }

  if (data.kind === 'refused') {
    return (
      <>
        <PageHeader title="Staff member" actions={backLink} />
        <EmptyState>
          <p>{data.message}</p>
          <p className="mt-1 text-sm">You can only open your own page unless you may see the team.</p>
        </EmptyState>
      </>
    )
  }

  const member = patched?.base === data ? patched.member : data.member
  const subtitle = member.title ? `${roleLabel(member.role)} · ${member.title}` : roleLabel(member.role)

  return (
    <>
      <PageHeader title={member.fullName} description={subtitle} actions={backLink} />
      {error && (
        <div className="mb-3">
          <ErrorState message={error} onRetry={reload} title="This page could not be refreshed" />
        </div>
      )}
      <MemberProfile key={member.id} member={member} onChanged={changed} />
    </>
  )
}
