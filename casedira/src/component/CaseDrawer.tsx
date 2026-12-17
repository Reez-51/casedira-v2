
import { useEffect, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { api, type CaseDetail } from '../api'
import { useDocumentEvent } from '../hooks/useDocumentEvent'
import { ID_PATTERN, caseUrl } from '../routes'
import { useCaseDrawer } from '../state/useCaseDrawer'
import Button from './Button'
import Pill from './Pill'

function formatDate(value?: string | null) {
  if (!value) return 'Not available'

  const parts = value.split('-')

  if (parts.length === 3) {
    const date = new Date(
      Number(parts[0]),
      Number(parts[1]) - 1,
      Number(parts[2]),
    )
    return date.toLocaleDateString()
  }

  const date = new Date(value)
  return Number.isNaN(date.getTime())
    ? 'Not available'
    : date.toLocaleDateString()
}

function formatDateTime(value: string) {
  const date = new Date(value)
  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleString()
}

function Detail({
  label,
  children,
}: {
  label: string
  children: ReactNode
}) {
  return (
    <div className="border-b border-line py-3">
      <p className="text-xs font-medium uppercase tracking-wide text-mute">
        {label}
      </p>
      <div className="mt-1 break-words text-sm">
        {children ?? 'Not available'}
      </div>
    </div>
  )
}

function personName(
  person: { id: string; full_name: string | null } | null,
) {
  if (!person) return 'Not assigned'
  return person.full_name || person.id || 'A colleague'
}

export default function CaseDrawer() {
  const { caseId, close } = useCaseDrawer()

  // Open whenever the URL names a case. It must not depend on the case being in the list that
  // is on screen: the list is one server page and changes with the page, search and category.
  const selected = Boolean(caseId)

  const [loadedDetail, setDetail] = useState<CaseDetail | null>(null)
  const [loadingNow, setLoadingDetail] = useState(false)
  const [loadError, setError] = useState('')

  // With no case open the drawer shows nothing from the previous one. Derived on render rather
  // than reset inside the effect (setting state synchronously in an effect cascades renders).
  const c = caseId ? loadedDetail : null
  const loadingDetail = Boolean(caseId) && loadingNow
  const error = caseId ? loadError : ''

  useDocumentEvent('keydown', (e) => {
    if (e.key === 'Escape') close()
  })

  useEffect(() => {
    if (!caseId) return

    let cancelled = false

    async function loadDetails() {
      setLoadingDetail(true)
      setDetail(null)
      setError('')

      try {
        const result = await api.caseDetails(caseId!)

        if (!cancelled) {
          setDetail(result)
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : 'Unable to load case details.',
          )
        }
      } finally {
        if (!cancelled) {
          setLoadingDetail(false)
        }
      }
    }

    void loadDetails()

    return () => {
      cancelled = true
    }
  }, [caseId])

  return (
    <aside
      className={`fixed inset-y-0 right-0 z-20 w-[min(480px,100%)] overflow-auto border-l border-line bg-surface p-[22px] pt-[calc(22px+env(safe-area-inset-top,0px))] transition-transform duration-[220ms] ${
        selected
          ? 'translate-x-0 shadow-[-12px_0_32px_rgba(0,0,0,0.25)]'
          : 'translate-x-full'
      }`}
      aria-label="Case details"
      aria-hidden={!selected}
      inert={!selected}
    >
      <div className="flex items-center justify-between">
        <h2 className="text-xl font-semibold">Case details</h2>
        <Button onClick={close}>Close</Button>
      </div>

      {loadingDetail && (
        <div className="mt-8 rounded-xl border border-line bg-soft p-5">
          <p className="text-sm text-mute">
            Loading complete case record…
          </p>
        </div>
      )}

      {!loadingDetail && error && (
        <div className="mt-5 rounded-xl border border-red-300 bg-red-50 p-4 text-sm text-red-800">
          <p className="font-semibold">Unable to load case details</p>
          <p className="mt-2">{error}</p>
          <button
            type="button"
            className="mt-3 font-semibold underline"
            onClick={() => {
              if (caseId) {
                setError('')
                setLoadingDetail(true)
                void api.caseDetails(caseId)
                  .then(setDetail)
                  .catch((err) =>
                    setError(
                      err instanceof Error
                        ? err.message
                        : 'Unable to load case details.',
                    ),
                  )
                  .finally(() => setLoadingDetail(false))
              }
            }}
          >
            Try again
          </button>
        </div>
      )}

      {!loadingDetail && !error && c && (
        <>
          <div className="my-5">
            <p className="text-xs font-medium uppercase tracking-wide text-mute">
              {c.reference}
            </p>

            <h3 className="mt-2 text-2xl font-semibold">
              {c.client_name}
            </h3>

            <p className="mt-2 text-sm text-mute">{c.title}</p>

            <div className="mt-3 flex flex-wrap gap-2">
              <Pill
                tone={
                  c.safety_concern ? 'b' : c.is_urgent ? 'w' : ''
                }
              >
                {c.status.replace('_', ' ')}
              </Pill>

              {c.is_urgent && <Pill tone="w">Urgent</Pill>}

              {c.safety_concern && (
                <Pill tone="b">Safety concern</Pill>
              )}
            </div>

            {/* The drawer is a summary; the whole case (edit, notes, parties, documents, tasks) is its own page. */}
            {ID_PATTERN.test(c.id) && (
              <Link
                to={caseUrl(c.id)}
                className="mt-4 inline-block rounded-[10px] border border-primary bg-primary px-3.5 py-2 text-sm font-semibold text-white hover:bg-primary-2"
              >
                Open full case
              </Link>
            )}
          </div>

          <h3 className="mt-5 text-[17px] font-semibold">
            Case information
          </h3>

          <Detail label="Description">{c.description}</Detail>
          <Detail label="Focus area">{c.focus_area?.name}</Detail>
          <Detail label="Lead staff">{personName(c.lead)}</Detail>
          <Detail label="Deadline">{formatDate(c.deadline_date)}</Detail>
          <Detail label="Created">{formatDateTime(c.created_at)}</Detail>
          <Detail label="Last updated">{formatDateTime(c.updated_at)}</Detail>
          <Detail label="Outcome">{c.outcome}</Detail>

          <h3 className="mt-6 text-[17px] font-semibold">
            Client information
          </h3>

          <Detail label="Client type">{c.client_type}</Detail>
          <Detail label="Email">{c.client_email}</Detail>
          <Detail label="Phone">{c.client_phone}</Detail>
          <Detail label="Preferred contact">
            {c.preferred_contact_method}
          </Detail>
          <Detail label="Preferred language">{c.preferred_language}</Detail>
          <Detail label="Safe to leave a message">
            {c.safe_to_leave_message === null
              ? 'Not specified'
              : c.safe_to_leave_message
                ? 'Yes'
                : 'No'}
          </Detail>
          <Detail label="Client location">
            {[c.client_city, c.client_state, c.client_country]
              .filter(Boolean)
              .join(', ')}
          </Detail>

          <h3 className="mt-6 text-[17px] font-semibold">
            Incident information
          </h3>

          <Detail label="Incident date">
            {formatDate(c.incident_date)}
          </Detail>
          <Detail label="Incident ongoing">
            {c.incident_ongoing === null
              ? 'Not specified'
              : c.incident_ongoing
                ? 'Yes'
                : 'No'}
          </Detail>
          <Detail label="Incident location">
            {[c.incident_city, c.incident_state, c.incident_country]
              .filter(Boolean)
              .join(', ')}
          </Detail>
          <Detail label="Other parties">{c.other_parties}</Detail>
          <Detail label="Urgency reason">{c.urgency_reason}</Detail>
          <Detail label="Already in court">
            {c.already_in_court === null
              ? 'Not specified'
              : c.already_in_court
                ? 'Yes'
                : 'No'}
          </Detail>
          <Detail label="People affected">{c.people_affected}</Detail>
          <Detail label="Desired outcome">{c.desired_outcome}</Detail>

          <h3 className="mt-6 text-[17px] font-semibold">
            Assigned staff
          </h3>

          <Detail label="Case lead">{personName(c.lead)}</Detail>

          {c.assignees.length > 0 ? (
            c.assignees.map((person) => (
              <Detail
                key={person.id}
                label={`Assignment · ${person.role}`}
              >
                {person.full_name || person.id || 'A colleague'}
              </Detail>
            ))
          ) : (
            <p className="py-3 text-sm text-mute">
              No staff assignments returned.
            </p>
          )}

          <h3 className="mt-6 text-[17px] font-semibold">
            Case history
          </h3>

          {c.events.length > 0 ? (
            <ul className="my-4 border-l-2 border-line">
              {c.events.map((event) => (
                <li
                  key={event.id}
                  className="relative pb-5 pl-4 before:absolute before:top-1.5 before:-left-1.5 before:size-2.5 before:rounded-full before:bg-brand"
                >
                  <p className="font-medium">
                    {event.event.replaceAll('_', ' ')}
                  </p>

                  <p className="mt-1 text-xs text-mute">
                    {formatDateTime(event.created_at)}
                  </p>

                  <p className="mt-1 text-sm text-mute">
                    Actor: {personName(event.actor)}
                  </p>

                  {event.profile && (
                    <p className="mt-1 text-sm text-mute">
                      Staff member: {personName(event.profile)}
                    </p>
                  )}

                  {event.from_value && (
                    <p className="mt-1 text-xs text-mute">
                      From: {event.from_value}
                    </p>
                  )}

                  {event.to_value && (
                    <p className="mt-1 text-xs text-mute">
                      To: {event.to_value}
                    </p>
                  )}

                  {event.reason && (
                    <p className="mt-1 text-sm">
                      Reason: {event.reason}
                    </p>
                  )}

                  {event.detail && (
                    <p className="mt-1 text-sm">{event.detail}</p>
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <p className="py-3 text-sm text-mute">
              No history events returned.
            </p>
          )}

          <h3 className="mt-6 text-[17px] font-semibold">
            Case closure
          </h3>

          <Detail label="Closed date">
            {formatDate(c.closed_at)}
          </Detail>
          <Detail label="Closing notes">{c.closing_notes}</Detail>
          <Detail label="Closed by">{personName(c.closed_by)}</Detail>

          <div className="mt-6 rounded-xl border border-line bg-soft p-4">
            <p className="text-sm font-semibold">
              Privacy notice
            </p>
            <p className="mt-1 text-xs text-mute">
              Sensitive safety details and prior actions are not displayed
              in this view until their access permissions are confirmed.
            </p>
          </div>
        </>
      )}
    </aside>
  )
}
