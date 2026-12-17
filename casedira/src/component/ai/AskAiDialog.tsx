import { Send, X } from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { MAX_QUESTION_LENGTH, safeCaseLinks, type ChatEntry } from '../../ai/chat'
import type { AiAssistant } from '../../ai/types'
import Button from '../Button'
import { AiGeneratedTag, AiIcon, AiStatusPill } from './AiMark'

/** Only offered when an assistant is connected: they fill the box, the person still presses Send. */
const SUGGESTIONS = ['Which of my cases need attention this week?', 'What is overdue?', 'Summarise my urgent cases.']

function Entry({ entry, onOpenCase, onRetry }: { entry: ChatEntry; onOpenCase: (id: string) => void; onRetry: () => void }) {
  if (entry.role === 'user') {
    return (
      <li className="flex justify-end">
        <p className="max-w-[85%] rounded-2xl rounded-br-md bg-primary px-3.5 py-2 text-sm whitespace-pre-wrap text-white">
          {entry.text}
        </p>
      </li>
    )
  }

  if (entry.role === 'error') {
    return (
      <li className="rounded-[14px] border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-800" role="alert">
        <p>{entry.text}</p>
        <Button size="sm" className="mt-2" onClick={onRetry}>
          Try again
        </Button>
      </li>
    )
  }

  const links = safeCaseLinks(entry.cases)
  return (
    <li className="max-w-[92%]">
      <AiGeneratedTag />
      <p className="mt-1 rounded-2xl rounded-tl-md bg-soft px-3.5 py-2 text-sm whitespace-pre-wrap">{entry.text}</p>
      {links.length > 0 && (
        <p className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs text-mute">
          Cases mentioned:
          {links.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => onOpenCase(c.id)}
              className="rounded-full border border-line px-2 py-0.5 font-medium text-brand hover:border-brand"
            >
              {c.reference || 'Open case'}
            </button>
          ))}
        </p>
      )}
    </li>
  )
}

/**
 * The "Ask AI" panel: a modal conversation. With no AI service connected, it says so, keeps the question
 * box off, and answers nothing. The conversation itself lives in the caller (so it survives closing).
 */
export default function AskAiDialog({
  open,
  onClose,
  assistant,
  entries,
  pending,
  onSend,
  onRetry,
  onClear,
  onOpenCase,
}: {
  open: boolean
  onClose: () => void
  assistant: AiAssistant
  entries: ChatEntry[]
  pending: boolean
  /** Returns why the question was not sent, or `null` when it was. */
  onSend: (draft: string) => string | null
  onRetry: () => void
  onClear: () => void
  onOpenCase: (caseId: string) => void
}) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const logEndRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const [draft, setDraft] = useState('')
  const [problem, setProblem] = useState<string | null>(null)

  // The native dialog gives the focus trap, Escape, the backdrop and focus return to the button that opened it.
  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    if (open && !dialog.open) {
      dialog.showModal()
      // Straight to the question box when there is one; otherwise the browser leaves focus on Close.
      inputRef.current?.focus()
    }
    if (!open && dialog.open) dialog.close()
  }, [open])

  // Keep the newest message in view.
  useEffect(() => {
    logEndRef.current?.scrollIntoView?.({ block: 'end' })
  }, [entries.length, pending])

  const connected = assistant.connected

  const submit = (e?: FormEvent) => {
    e?.preventDefault()
    const why = onSend(draft)
    setProblem(why)
    // Keep what was typed when it was not sent; clear it once it was.
    if (!why) setDraft('')
  }

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    // Enter sends, Shift+Enter is a new line. Not while an input method is composing.
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault()
      submit()
    }
  }

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="ask-ai-title"
      onClose={onClose}
      onClick={(e) => {
        // A click on the dimmed backdrop (the dialog element itself, not its content) closes it.
        if (e.target === e.currentTarget) onClose()
      }}
      className="m-auto h-[min(680px,calc(100dvh-24px))] w-[min(680px,calc(100vw-24px))] rounded-[20px] border border-line bg-surface p-0 text-ink shadow-[0_24px_64px_rgba(0,0,0,0.25)] backdrop:bg-black/45 open:flex open:flex-col"
    >
      <header className="flex items-center gap-3 border-b border-line px-5 py-4 phone:px-4">
        <AiIcon />
        <div className="min-w-0 flex-1">
          <h2 id="ask-ai-title" className="text-[20px]">
            Ask AI
          </h2>
          <div className="mt-1">
            <AiStatusPill connected={connected} />
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close Ask AI"
          className="grid size-9 place-items-center rounded-full border border-line hover:border-brand"
        >
          <X size={18} aria-hidden="true" />
        </button>
      </header>

      <div className="flex-1 overflow-y-auto px-5 py-4 phone:px-4">
        {!connected ? (
          <div className="rounded-[14px] bg-soft p-4 text-sm">
            <p className="font-semibold">The AI assistant is not connected yet.</p>
            <p className="mt-1 text-mute">
              There is no AI service behind this panel, so questions cannot be answered and nothing you type is sent
              anywhere. The priorities and counts on your dashboard are worked out from your own cases and do not need
              it.
            </p>
          </div>
        ) : entries.length === 0 ? (
          <div>
            <p className="text-sm text-mute">
              Ask about your cases in plain words. Answers are written by an AI and can be wrong: check them against the
              case before you act.
            </p>
            <ul className="mt-3 flex flex-wrap gap-2">
              {SUGGESTIONS.map((s) => (
                <li key={s}>
                  <button
                    type="button"
                    onClick={() => setDraft(s)}
                    className="rounded-full border border-line px-3 py-1.5 text-sm hover:border-brand"
                  >
                    {s}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <ol aria-label="Conversation" className="space-y-3.5">
            {entries.map((entry) => (
              <Entry key={entry.id} entry={entry} onOpenCase={onOpenCase} onRetry={onRetry} />
            ))}
            {pending && (
              <li role="status" className="text-sm text-mute">
                Thinking…
              </li>
            )}
          </ol>
        )}
        <div ref={logEndRef} />
      </div>

      <form onSubmit={submit} className="border-t border-line px-5 py-3 phone:px-4">
        <label htmlFor="ask-ai-input" className="sr-only">
          Your question
        </label>
        <div className="flex items-end gap-2">
          <textarea
            id="ask-ai-input"
            ref={inputRef}
            rows={2}
            value={draft}
            maxLength={MAX_QUESTION_LENGTH}
            disabled={!connected}
            placeholder={connected ? 'Ask about your cases…' : 'Available once an AI service is connected'}
            aria-describedby={problem ? 'ask-ai-problem' : undefined}
            aria-invalid={problem ? true : undefined}
            onChange={(e) => {
              setDraft(e.target.value)
              if (problem) setProblem(null)
            }}
            onKeyDown={onKeyDown}
            className="min-h-[44px] flex-1 resize-none rounded-[12px] border border-line bg-surface px-3 py-2 text-sm placeholder:text-mute focus:border-primary focus:outline-none disabled:bg-soft"
          />
          <Button
            variant="primary"
            type="submit"
            disabled={!connected || pending || draft.trim().length === 0}
            className="inline-flex items-center gap-1.5"
          >
            <Send size={15} aria-hidden="true" />
            Send
          </Button>
        </div>
        <div className="mt-2 flex items-center justify-between gap-3 text-xs text-mute">
          <span id="ask-ai-problem" role={problem ? 'alert' : undefined} className={problem ? 'text-bad' : ''}>
            {problem ?? (connected ? 'Enter to send, Shift+Enter for a new line.' : '')}
          </span>
          {entries.length > 0 && (
            <button type="button" onClick={onClear} className="font-medium hover:text-brand">
              Clear conversation
            </button>
          )}
        </div>
      </form>
    </dialog>
  )
}
