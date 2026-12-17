import type { AiAnswer, AiCaseLink, AiMessage } from './types.ts'

/*
 * The conversation in the "Ask AI" panel: pure state and rules (no React, no network), unit-tested.
 * The panel only ever shows what the person typed, what the assistant answered, and errors. Nothing is
 * pre-filled with answers.
 */

export const MAX_QUESTION_LENGTH = 1000
/** How many earlier messages go along with a question (the person's words and the earlier answers). */
export const MAX_HISTORY = 6

export interface ChatEntry {
  id: number
  role: 'user' | 'assistant' | 'error'
  text: string
  cases?: AiCaseLink[]
  /** An error remembers the question, so "Try again" can ask it again. */
  question?: string
}

export interface ChatState {
  entries: ChatEntry[]
  /** A question is waiting for its answer. */
  pending: boolean
  nextId: number
}

export const initialChat: ChatState = { entries: [], pending: false, nextId: 1 }

export type ChatEvent =
  | { type: 'asked'; question: string }
  | { type: 'answered'; answer: AiAnswer }
  | { type: 'failed'; message: string; question: string }
  | { type: 'retry' }
  | { type: 'cleared' }

export function chatReducer(state: ChatState, event: ChatEvent): ChatState {
  switch (event.type) {
    case 'asked':
      if (state.pending) return state
      return {
        entries: [...state.entries, { id: state.nextId, role: 'user', text: event.question }],
        pending: true,
        nextId: state.nextId + 1,
      }
    case 'answered':
      if (!state.pending) return state
      return {
        entries: [...state.entries, { id: state.nextId, role: 'assistant', text: event.answer.text, cases: event.answer.cases }],
        pending: false,
        nextId: state.nextId + 1,
      }
    case 'failed':
      if (!state.pending) return state
      return {
        entries: [...state.entries, { id: state.nextId, role: 'error', text: event.message, question: event.question }],
        pending: false,
        nextId: state.nextId + 1,
      }
    case 'retry': {
      // Only the last entry can be retried, and only an error: the question above it is asked again, not duplicated.
      const last = state.entries[state.entries.length - 1]
      if (state.pending || !last || last.role !== 'error') return state
      return { ...state, entries: state.entries.slice(0, -1), pending: true }
    }
    case 'cleared':
      return { ...initialChat, nextId: state.nextId }
  }
}

/** Why this question cannot be sent, or `null`. */
export function questionError(draft: string): string | null {
  const text = draft.trim()
  if (text.length === 0) return 'Type a question first.'
  if (text.length > MAX_QUESTION_LENGTH) return `Keep the question under ${MAX_QUESTION_LENGTH} characters.`
  return null
}

/** The recent conversation to send with a question: real turns only (errors are not part of it). */
export function historyFor(entries: readonly ChatEntry[]): AiMessage[] {
  return entries
    .flatMap((e): AiMessage[] => (e.role === 'error' ? [] : [{ role: e.role, text: e.text }]))
    .slice(-MAX_HISTORY)
}

/** The question to ask again for a "Try again", if the conversation ends in an error. */
export function retryQuestion(entries: readonly ChatEntry[]): string | null {
  const last = entries[entries.length - 1]
  return last && last.role === 'error' && last.question ? last.question : null
}

const CASE_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** A reply is untrusted: only real case ids become links, at most 5, each once. */
export function safeCaseLinks(cases: readonly AiCaseLink[] | undefined): AiCaseLink[] {
  const seen = new Set<string>()
  const out: AiCaseLink[] = []
  for (const c of cases ?? []) {
    if (typeof c?.id !== 'string' || !CASE_ID.test(c.id) || seen.has(c.id)) continue
    seen.add(c.id)
    out.push({ id: c.id, reference: typeof c.reference === 'string' ? c.reference.slice(0, 40) : undefined })
    if (out.length === 5) break
  }
  return out
}
