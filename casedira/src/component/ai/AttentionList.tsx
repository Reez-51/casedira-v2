import { CircleCheck, Sparkles } from 'lucide-react'
import { useState } from 'react'
import type { AiAssistant } from '../../ai/types'
import type { CaseAlert } from '../../caseSignals'
import { useResource } from '../../hooks/useResource'
import Button from '../Button'
import { ErrorState, LoadingState } from '../feedback/StateViews'
import { AiGeneratedTag } from './AiMark'

/** The card shows this many; the rest are in the caseload below, which the server already orders by priority. */
const MAX_ALERTS_SHOWN = 5

function Summary({ assistant, caseId }: { assistant: AiAssistant; caseId: string }) {
  const { data, error, loading, reload } = useResource(`aiSummary:${caseId}`, (signal) =>
    assistant.summarizeCase(caseId, signal),
  )

  if (loading) return <LoadingState label="Summarising…" />
  if (error || !data) return <ErrorState title="No summary" message={error ?? 'The assistant returned nothing.'} onRetry={reload} />
  return (
    <div className="mt-2">
      <AiGeneratedTag />
      <p className="mt-1 text-sm whitespace-pre-wrap">{data.text}</p>
    </div>
  )
}

function AlertRow({ alert, assistant, onOpen }: { alert: CaseAlert; assistant: AiAssistant; onOpen: (id: string) => void }) {
  const [summaryOpen, setSummaryOpen] = useState(false)

  return (
    <li className="rounded-[14px] border border-line hover:border-brand">
      <div className="p-3">
        <button type="button" onClick={() => onOpen(alert.id)} className="block w-full text-left">
          <span className="block truncate font-semibold">{alert.title}</span>
          <span className="block truncate text-xs text-mute">
            {alert.reference || 'Case reference unavailable'}
            {alert.clientName ? ` · ${alert.clientName}` : ''}
          </span>
        </button>

        <ul aria-label="Why this case is flagged" className="mt-2 space-y-1">
          {alert.reasons.map((r) => (
            <li key={r.kind} className="flex items-start gap-2 text-sm">
              <span
                aria-hidden="true"
                className={`mt-[7px] size-1.5 shrink-0 rounded-full ${r.severity === 'high' ? 'bg-bad' : 'bg-warn'}`}
              />
              <span>{r.text}</span>
            </li>
          ))}
        </ul>
      </div>

      {/* Only when an AI service is connected: with none, there is nothing to press and nothing is shown. */}
      {assistant.connected && (
        <div className="border-t border-line px-3 py-2">
          <Button
            size="sm"
            className="inline-flex items-center gap-1.5"
            aria-expanded={summaryOpen}
            onClick={() => setSummaryOpen((v) => !v)}
          >
            <Sparkles size={13} aria-hidden="true" />
            {summaryOpen ? 'Hide summary' : 'Summarise'}
          </Button>
          {summaryOpen && <Summary assistant={assistant} caseId={alert.id} />}
        </div>
      )}
    </li>
  )
}

export default function AttentionList({
  alerts,
  assistant,
  onOpen,
}: {
  alerts: CaseAlert[]
  assistant: AiAssistant
  onOpen: (caseId: string) => void
}) {
  const shown = alerts.slice(0, MAX_ALERTS_SHOWN)
  const hidden = alerts.length - shown.length

  return (
    <div>
      <h3 className="flex items-baseline gap-2 text-[15px]">
        Needs attention
        {alerts.length > 0 && <span className="text-xs font-normal text-mute">{alerts.length} flagged</span>}
      </h3>

      {shown.length === 0 ? (
        <div className="mt-3 flex items-start gap-3 rounded-[14px] bg-soft p-4 text-sm">
          <CircleCheck size={18} className="mt-0.5 shrink-0 text-ok" aria-hidden="true" />
          <p>
            <strong>Nothing needs attention right now.</strong> No urgent or safety flags, no deadlines in the next
            7 days, and no overdue tasks.
          </p>
        </div>
      ) : (
        <ul className="mt-3 space-y-2.5">
          {shown.map((a) => (
            <AlertRow key={a.id} alert={a} assistant={assistant} onOpen={onOpen} />
          ))}
        </ul>
      )}

      {hidden > 0 && (
        <p className="mt-3 text-xs text-mute">
          {hidden} more flagged. Your full caseload is below, with urgent cases first.
        </p>
      )}
    </div>
  )
}
