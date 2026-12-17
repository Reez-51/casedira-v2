import { useRef, useState } from 'react'
import type { TurnstileInstance } from '@marsidev/react-turnstile'

/**
 * The Cloudflare Turnstile check that the public forms (and "forgot password") send as
 * `captcha_token` ("required in production"). A token works ONCE, so:
 *
 *   - `take()` hands out the current token and immediately starts the next check. A form that makes
 *     two calls (get upload links, then send) takes one token per call.
 *   - The token is held only by the widget. It is never put in state, a URL or the console.
 *
 * `state` is what the form shows: `checking` (the button waits), `ready`, or `failed` (the widget
 * could not run: blocked, offline, an unknown site key). A failed check does not block sending:
 * the server decides (it refuses a missing token in production, and may not ask for one elsewhere).
 */
export type HumanCheckState = 'checking' | 'ready' | 'failed'

export interface HumanCheckControl {
  /** The widget's `ref`: it lets `take` and `retry` reach the widget. */
  attach: (instance: TurnstileInstance | null | undefined) => void
  state: HumanCheckState
  onSuccess: () => void
  onExpire: () => void
  onError: () => void
  /** Start the check again (after a failure). */
  retry: () => void
  /** One single-use token, or `undefined` when the check could not run. Throws if it does not finish in time. */
  take: () => Promise<string | undefined>
}

/** How long to wait for a check to finish before giving up (an interactive challenge can take a while). */
const WAIT_MS = 45_000

export function useHumanCheck(): HumanCheckControl {
  const widget = useRef<TurnstileInstance | undefined>(undefined)
  const [state, setState] = useState<HumanCheckState>('checking')
  // `state` is stale inside a handler that is already running: this one is always current.
  const failed = useRef(false)

  const onSuccess = () => {
    failed.current = false
    setState('ready')
  }
  const onExpire = () => setState('checking')
  const onError = () => {
    failed.current = true
    setState('failed')
  }

  return {
    attach: (instance) => {
      widget.current = instance ?? undefined
    },
    state,
    onSuccess,
    onExpire,
    onError,
    retry: () => {
      failed.current = false
      setState('checking')
      widget.current?.reset()
    },
    async take() {
      const instance = widget.current
      if (failed.current || !instance) return undefined
      let token: string
      try {
        token = await instance.getResponsePromise(WAIT_MS)
      } catch {
        throw new Error('The security check did not finish. Wait for it to complete, or reload the page, and try again.')
      }
      // Spent: start the next check now, so the second call of a form (or a retry) has a fresh one.
      instance.reset()
      setState('checking')
      return token
    },
  }
}
