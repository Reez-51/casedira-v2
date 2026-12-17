import { useRef, useState } from 'react'
import { fieldErrors, userMessage } from '../http'

export interface Action<A extends unknown[], R> {
  /** Run it. Resolves to the result, or `undefined` if it failed (the failure is in `error` / `fieldErrors`). A second call while one is running does nothing. */
  run: (...args: A) => Promise<R | undefined>
  pending: boolean
  /** A sentence for the person, from the last failure. */
  error: string
  /** The server's `details`: `{ fieldName: message }`. Empty unless the last failure was a 400 with details. */
  fieldErrors: Record<string, string>
  /** Forget the last failure (e.g. when the person edits the form). */
  reset: () => void
}

/**
 * Run something that changes data (a POST/PATCH/PUT/DELETE) from a button or a form, once at a time.
 *
 *   const save = useAction((body: Body) => casesApi.create(body, keys.current(JSON.stringify(body))))
 *   const result = await save.run(body)      // undefined if it failed; save.error / save.fieldErrors say why
 *
 * A double click calls `run` twice in the same tick, before React has re-rendered the button as
 * disabled, so the guard is a ref (immediate), not just the `pending` state.
 */
export function useAction<A extends unknown[], R>(fn: (...args: A) => Promise<R>): Action<A, R> {
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const [fields, setFields] = useState<Record<string, string>>({})
  const running = useRef(false)

  async function run(...args: A): Promise<R | undefined> {
    if (running.current) return undefined
    running.current = true
    setPending(true)
    setError('')
    setFields({})
    try {
      return await fn(...args)
    } catch (e) {
      const details = fieldErrors(e)
      setFields(details)
      // Field errors are shown on their fields; a banner is for everything else.
      setError(Object.keys(details).length > 0 ? '' : userMessage(e))
      return undefined
    } finally {
      running.current = false
      setPending(false)
    }
  }

  return {
    run,
    pending,
    error,
    fieldErrors: fields,
    reset: () => {
      setError('')
      setFields({})
    },
  }
}
