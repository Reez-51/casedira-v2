import { Sparkles } from 'lucide-react'
import { useState } from 'react'
import { safeCaseLinks } from '../../ai/chat'
import type { AiAssistant } from '../../ai/types'
import { useAiChat } from '../../hooks/useAiChat'
import { useCaseSignals } from '../../hooks/useCaseSignals'
import { useResource } from '../../hooks/useResource'
import { useApp } from '../../state/AppContext'
import { useCaseDrawer } from '../../state/useCaseDrawer'
import Button from '../Button'
import { ErrorState, LoadingState } from '../feedback/StateViews'
import { AiGeneratedTag, AiIcon, AiStatusPill } from './AiMark'
import AskAiDialog from './AskAiDialog'
import AttentionList from './AttentionList'
import Glance from './Glance'

const shimmer = 'animate-shimmer rounded-[14px] bg-linear-to-r from-line via-soft to-line bg-[length:200%_100%]'

/** The two real-data panels. Mounted only while online, so going offline never shows a failed request. */
function SignalsBody({ assistant, onOpen }: { assistant: AiAssistant; onOpen: (caseId: string) => void }) {
  const { overview } = useApp()
  const { data, error, loading, reload } = useCaseSignals()

  if (loading && !data) {
    return (
      <div aria-busy="true" className="grid grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] tablet:grid-cols-1">
        <div className="space-y-2.5 p-5 phone:p-4">
          <div className={`${shimmer} h-[84px]`} />
          <div className={`${shimmer} h-[84px]`} />
        </div>
        <div className="p-5 phone:p-4">
          <div className={`${shimmer} h-[170px]`} />
        </div>
      </div>
    )
  }

  if (error || !data) {
    return (
      <div className="p-5 phone:p-4">
        <ErrorState title="Priorities could not be loaded" message={error ?? 'Nothing came back.'} onRetry={reload} />
      </div>
    )
  }

  return (
    <div className="grid grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] tablet:grid-cols-1">
      <div className="p-5 phone:p-4">
        <AttentionList alerts={data.alerts} assistant={assistant} onOpen={onOpen} />
      </div>
      <div className="border-l border-line p-5 tablet:border-t tablet:border-l-0 phone:p-4">
        <Glance signals={data} overview={overview} onOpen={onOpen} />
      </div>
    </div>
  )
}

/** AI insights across the caseload. Mounted only when an assistant is connected: there is nothing to show without one. */
function Insights({ assistant, onOpen }: { assistant: AiAssistant; onOpen: (caseId: string) => void }) {
  const { data, error, loading, reload } = useResource('aiInsights', (signal) => assistant.insights(signal))

  return (
    <div className="border-t border-line p-5 phone:p-4">
      <h3 className="flex items-center gap-2 text-[15px]">
        Insights <AiGeneratedTag />
      </h3>
      {loading && !data ? (
        <LoadingState label="Looking at your caseload…" />
      ) : error || !data ? (
        <div className="mt-3">
          <ErrorState title="Insights could not be loaded" message={error ?? 'Nothing came back.'} onRetry={reload} />
        </div>
      ) : data.length === 0 ? (
        <p className="mt-2 text-sm text-mute">No insights to show right now.</p>
      ) : (
        <ul className="mt-3 grid grid-cols-2 gap-3 tablet:grid-cols-1">
          {data.map((i) => (
            <li key={i.id} className="rounded-[14px] border border-line p-3 text-sm">
              <p className="font-semibold">{i.title}</p>
              <p className="mt-1 whitespace-pre-wrap">{i.text}</p>
              {safeCaseLinks(i.cases).length > 0 && (
                <p className="mt-2 flex flex-wrap gap-1.5">
                  {safeCaseLinks(i.cases).map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => onOpen(c.id)}
                      className="rounded-full border border-line px-2 py-0.5 text-xs font-medium text-brand hover:border-brand"
                    >
                      {c.reference || 'Open case'}
                    </button>
                  ))}
                </p>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

/**
 * The dashboard's AI Assistant card.
 *
 *  - "Needs attention" and "At a glance" are REAL, worked out from the person's own cases and tasks by
 *    fixed rules (`caseSignals.ts`). They are not AI, and the card says so.
 *  - Insights, per-case summaries and answers to questions come from an AI service through
 *    `AiAssistant` (`src/ai`). None is connected today, so none of that is shown: the card says "not
 *    connected" and offers nothing that pretends otherwise.
 */
export default function AiAssistantCard({ assistant }: { assistant: AiAssistant }) {
  const { online } = useApp()
  const { open: openCase } = useCaseDrawer()
  const chat = useAiChat(assistant)
  const [asking, setAsking] = useState(false)

  const openCaseFromDialog = (caseId: string) => {
    // The case opens in the side drawer: close the modal first so it is not left covering it.
    setAsking(false)
    openCase(caseId)
  }

  return (
    <section
      aria-labelledby="ai-assistant-title"
      className="mt-5 overflow-hidden rounded-[20px] border border-line bg-surface shadow-[0_4px_16px_rgba(0,0,0,0.05)]"
    >
      <header className="flex flex-wrap items-center gap-x-3 gap-y-3 border-b border-line px-5 py-4 phone:px-4">
        <AiIcon />
        <div className="min-w-0 flex-1 basis-[220px]">
          <h2 id="ai-assistant-title" className="text-[20px]">
            AI Assistant
          </h2>
          <p className="text-sm text-mute">What needs your attention, and answers in plain words.</p>
        </div>
        <AiStatusPill connected={assistant.connected} />
        <Button variant="primary" className="inline-flex items-center gap-2" onClick={() => setAsking(true)}>
          <Sparkles size={15} aria-hidden="true" />
          Ask AI
        </Button>
      </header>

      {online ? (
        <SignalsBody assistant={assistant} onOpen={openCase} />
      ) : (
        <p className="p-5 text-sm text-mute phone:p-4">
          You are offline. What needs attention is read from the server, so it is not shown until you are back online.
        </p>
      )}

      {assistant.connected && <Insights assistant={assistant} onOpen={openCase} />}

      <footer className="border-t border-line bg-soft px-5 py-3 text-xs text-ink phone:px-4">
        {assistant.connected ? (
          <p>
            Anything marked AI-generated can be wrong. Check it against the case before you act on it.
          </p>
        ) : (
          <p>
            <strong className="font-semibold">How this works.</strong> “Needs attention” and “At a glance” are
            counted from your own cases by fixed rules; they are not written by AI. Insights, case summaries and
            answers to your questions will appear here once an AI service is connected. None is shown until then.
          </p>
        )}
      </footer>

      <AskAiDialog
        open={asking}
        onClose={() => setAsking(false)}
        assistant={assistant}
        entries={chat.entries}
        pending={chat.pending}
        onSend={chat.send}
        onRetry={chat.retry}
        onClear={chat.clear}
        onOpenCase={openCaseFromDialog}
      />
    </section>
  )
}
