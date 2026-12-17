import { useCallback, useEffect, useReducer, useRef } from 'react'
import { chatReducer, historyFor, initialChat, questionError, retryQuestion } from '../ai/chat'
import type { AiAssistant } from '../ai/types'
import { AiUnavailableError } from '../ai/unavailable'
import { userMessage } from '../http'

/**
 * The "Ask AI" conversation. It lives with the card (not the dialog), so closing and reopening the panel
 * keeps it, and leaving the dashboard drops it: nothing is stored anywhere.
 *
 * `send` does nothing unless an assistant is connected: with none, there is no request and no answer.
 */
export function useAiChat(assistant: AiAssistant) {
  const [state, dispatch] = useReducer(chatReducer, initialChat)
  const inFlight = useRef<AbortController | null>(null)

  // A reply that arrives after the person left (or cleared the conversation) is dropped, not shown.
  useEffect(() => {
    const ref = inFlight
    return () => ref.current?.abort()
  }, [])

  const run = useCallback(
    (question: string, history: ReturnType<typeof historyFor>) => {
      inFlight.current?.abort()
      const controller = new AbortController()
      inFlight.current = controller
      assistant.ask(question, history, controller.signal).then(
        (answer) => {
          if (!controller.signal.aborted) dispatch({ type: 'answered', answer })
        },
        (error: unknown) => {
          if (controller.signal.aborted) return
          const message =
            error instanceof AiUnavailableError
              ? error.message
              : userMessage(error, 'The assistant could not answer. Try again.')
          dispatch({ type: 'failed', message, question })
        },
      )
    },
    [assistant],
  )

  /** Returns why it was not sent, or `null` when it was. */
  const send = useCallback(
    (draft: string): string | null => {
      if (!assistant.connected) return 'The AI service is not connected yet.'
      if (state.pending) return 'Wait for the answer first.'
      const problem = questionError(draft)
      if (problem) return problem
      const question = draft.trim()
      dispatch({ type: 'asked', question })
      run(question, historyFor(state.entries))
      return null
    },
    [assistant.connected, run, state.entries, state.pending],
  )

  const retry = useCallback(() => {
    const question = retryQuestion(state.entries)
    if (!question || state.pending || !assistant.connected) return
    dispatch({ type: 'retry' })
    // The history is everything before the question that failed.
    const withoutError = state.entries.slice(0, -1)
    run(question, historyFor(withoutError.slice(0, -1)))
  }, [assistant.connected, run, state.entries, state.pending])

  const clear = useCallback(() => {
    inFlight.current?.abort()
    dispatch({ type: 'cleared' })
  }, [])

  return { entries: state.entries, pending: state.pending, send, retry, clear }
}
