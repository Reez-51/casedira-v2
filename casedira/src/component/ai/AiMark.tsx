import { Sparkles } from 'lucide-react'

/** The assistant's mark: a quiet brand-tinted tile with a sparkle. Decorative (the title next to it names it). */
export function AiIcon() {
  return (
    <span aria-hidden="true" className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand-soft text-brand">
      <Sparkles size={20} strokeWidth={1.75} />
    </span>
  )
}

/** Says out loud whether an AI service is behind the assistant. Text, not just a coloured dot. */
export function AiStatusPill({ connected }: { connected: boolean }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-line px-2.5 py-1 text-xs font-medium text-ink">
      <span aria-hidden="true" className={`size-1.5 rounded-full ${connected ? 'bg-ok' : 'bg-mute'}`} />
      {connected ? 'AI service connected' : 'AI service not connected'}
    </span>
  )
}

/** Marks text written by the AI, wherever it appears. */
export function AiGeneratedTag() {
  return (
    <span className="inline-flex items-center gap-1 text-xs font-medium text-brand">
      <Sparkles size={12} strokeWidth={2} aria-hidden="true" />
      AI-generated
    </span>
  )
}
