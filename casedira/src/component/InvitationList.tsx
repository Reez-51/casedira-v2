import { useEffect, useRef, useState } from 'react'
import { ApiError, createIdempotencyKeeper, isApiError, userMessage } from '../http'
import { invitationsApi, type InvitedPerson, type InviteResult, type StaffRole } from '../services'
import Button from './Button'
import EmptyState from './EmptyState'
import Pill from './Pill'

/*
 * The invitation list of the "Invite staff" page: who has been invited and has not activated yet,
 * each with a "Resend invitation" button (`POST /staff/{id}/resend-invite`).
 */

/** What resending failed with, in words for the person who clicked. */
function resendMessage(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 409 && error.code !== 'IDEMPOTENCY_IN_PROGRESS') {
      // The API: "409 if they have already activated (they can use Forgot password) or the account is suspended."
      return 'They have already activated their account, or the account is suspended. If they have forgotten their password they can use "Forgot password" on the sign-in page.'
    }
    if (error.status === 404) return 'That person could not be found. The list may be out of date.'
    if (error.status === 403) return "You don't have permission to resend this invitation."
  }
  return userMessage(error, 'The invitation could not be resent. Try again.')
}

type ResendState =
  | { kind: 'idle' }
  | { kind: 'sending' }
  | { kind: 'sent'; emailSent: boolean }
  | { kind: 'error'; message: string }

/**
 * One person's "Resend invitation". A double click sends one request (a flag, since state only
 * updates on the next render) and carries an `Idempotency-Key`, so a retry after a lost answer does
 * not send two emails. `onOutOfDate` is called when the server says they no longer need one.
 */
export function ResendButton({ person, onOutOfDate }: { person: InvitedPerson; onOutOfDate?: (person: InvitedPerson) => void }) {
  const [keys] = useState(() => createIdempotencyKeeper())
  const [state, setState] = useState<ResendState>({ kind: 'idle' })
  const sending = useRef(false)

  async function resend() {
    if (sending.current) return
    sending.current = true
    setState({ kind: 'sending' })

    try {
      const { emailSent } = await invitationsApi.resendInvite(person.id, keys.current())
      keys.done() // the next click is a new resend
      setState({ kind: 'sent', emailSent })
    } catch (error) {
      if (isApiError(error) && error.kind === 'idempotency_key_reused') keys.done()
      if (isApiError(error) && error.status === 409 && error.code !== 'IDEMPOTENCY_IN_PROGRESS') onOutOfDate?.(person)
      setState({ kind: 'error', message: resendMessage(error) })
    } finally {
      sending.current = false
    }
  }

  return (
    <div className="flex flex-col items-start gap-1 phone:items-stretch">
      <Button size="sm" onClick={resend} disabled={state.kind === 'sending'} aria-label={`Resend invitation to ${person.fullName}`}>
        {state.kind === 'sending' ? 'Sending...' : state.kind === 'sent' ? 'Resend again' : 'Resend invitation'}
      </Button>
      <span aria-live="polite" className="text-xs">
        {state.kind === 'sent' &&
          (state.emailSent ? (
            <span className="text-ok">A new link was emailed to {person.email}.</span>
          ) : (
            <span className="text-warn">A new link was created, but the email could not be delivered. Try again shortly.</span>
          ))}
        {state.kind === 'error' && <span className="text-bad">{state.message}</span>}
      </span>
    </div>
  )
}

const ROLE_LABEL: Record<StaffRole, string> = { paralegal: 'Paralegal', supervisor: 'Supervisor' }

function Row({
  person,
  status,
  canResend,
  onOutOfDate,
}: {
  person: InvitedPerson
  status: { label: string; tone: 'w' | 'ok' }
  canResend: boolean
  onOutOfDate?: (person: InvitedPerson) => void
}) {
  return (
    <li className="flex flex-wrap items-start justify-between gap-3 rounded-[14px] border border-line bg-surface p-3.5">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <b className="break-words">{person.fullName}</b>
          <Pill>{person.title ? `${ROLE_LABEL[person.role]} · ${person.title}` : ROLE_LABEL[person.role]}</Pill>
          <Pill tone={status.tone}>{status.label}</Pill>
        </div>
        <div className="mt-0.5 text-sm break-all text-mute">{person.email}</div>
      </div>
      {canResend && <ResendButton person={person} onOutOfDate={onOutOfDate} />}
    </li>
  )
}

/**
 * "Waiting to activate". With `view_staff` it is the server's own list (`GET /staff`, the people whose
 * `activated` is false), which survives a reload and includes invitations sent by others. Without it,
 * the API refuses the list, so it shows the invitations sent during this visit instead.
 *
 * `version` changes when an invitation is sent, so the list is read again.
 */
export function WaitingToActivate({
  canList,
  recent,
  version,
  canResend,
}: {
  canList: boolean
  /** Invitations sent during this visit, newest first. */
  recent: readonly InviteResult[]
  version: number
  /** May this person resend to someone of this role? (the API: onboard_paralegals / manage_supervisors) */
  canResend: (role: StaffRole) => boolean
}) {
  const [reload, setReload] = useState(0)
  // Why a row disappeared: its explanation would otherwise vanish with it.
  const [notice, setNotice] = useState('')
  const requestKey = `${version}:${reload}`
  const [loaded, setLoaded] = useState<{ key: string; people?: InvitedPerson[]; truncated?: boolean; error?: string }>({ key: '' })

  useEffect(() => {
    if (!canList) return
    const controller = new AbortController()
    invitationsApi.listAwaitingActivation(controller.signal).then(
      (result) => setLoaded({ key: requestKey, people: result.people, truncated: result.truncated }),
      (error) => {
        if (!controller.signal.aborted) setLoaded((prev) => ({ ...prev, key: requestKey, error: userMessage(error, 'The list could not be loaded.') }))
      },
    )
    return () => controller.abort()
  }, [canList, requestKey])

  const refresh = () => setReload((n) => n + 1)
  const outOfDate = (person: InvitedPerson) => {
    setNotice(`${person.fullName} has already activated their account, or it is suspended, so there is nothing to resend. The list has been refreshed.`)
    refresh()
  }

  let body
  if (!canList) {
    body =
      recent.length === 0 ? (
        <EmptyState className="p-5! text-sm">
          Invitations you send during this visit are listed here. You do not have permission to see the whole
          staff list.
        </EmptyState>
      ) : (
        <ul className="space-y-2.5">
          {recent.map((r) => (
            <Row
              key={r.person.id}
              person={r.person}
              status={r.emailSent ? { label: 'Invitation sent', tone: 'ok' } : { label: 'Email not delivered', tone: 'w' }}
              canResend={canResend(r.person.role)}
            />
          ))}
        </ul>
      )
  } else if (loaded.people === undefined && loaded.error === undefined) {
    body = (
      <p role="status" className="text-sm text-mute">
        Loading...
      </p>
    )
  } else if (loaded.people === undefined) {
    body = (
      <div role="alert" className="rounded-[14px] border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-800">
        {loaded.error}{' '}
        <button type="button" onClick={refresh} className="font-semibold underline">
          Try again
        </button>
      </div>
    )
  } else if (loaded.people.length === 0) {
    body = <EmptyState className="p-5! text-sm">Nobody is waiting: everyone who was invited has activated their account.</EmptyState>
  } else {
    const stale = loaded.key !== requestKey
    body = (
      <>
        {loaded.error && (
          <div role="alert" className="mb-2.5 rounded-[14px] border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-800">
            The list could not be refreshed: {loaded.error}{' '}
            <button type="button" onClick={refresh} className="font-semibold underline">
              Try again
            </button>
          </div>
        )}
        <ul aria-busy={stale} className={`space-y-2.5 ${stale ? 'opacity-60' : ''}`}>
          {loaded.people.map((person) => (
            <Row
              key={person.id}
              person={person}
              status={{ label: 'Waiting to activate', tone: 'w' }}
              canResend={canResend(person.role)}
              onOutOfDate={outOfDate}
            />
          ))}
        </ul>
        {loaded.truncated && (
          <p className="mt-2 text-xs text-mute">Only the first part of a very large team was checked.</p>
        )}
      </>
    )
  }

  return (
    <section aria-labelledby="waiting-heading" className="mt-8">
      <h3 id="waiting-heading" className="mb-3 text-[20px]">
        Waiting to activate
      </h3>
      {notice && (
        <div role="status" className="mb-2.5 flex items-start justify-between gap-3 rounded-[14px] border border-warn/40 bg-warn-soft px-4 py-3 text-sm">
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice('')} className="shrink-0 font-semibold underline">
            Dismiss
          </button>
        </div>
      )}
      {body}
    </section>
  )
}
