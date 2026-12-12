import { useEffect, useEffectEvent } from 'react'

/**
 * Listen to a `document` event for as long as the component is mounted (and `enabled`).
 * `handler` always sees the latest props and state, without re-subscribing on every render.
 */
export function useDocumentEvent<K extends keyof DocumentEventMap>(
  type: K,
  handler: (event: DocumentEventMap[K]) => void,
  enabled = true,
) {
  const onEvent = useEffectEvent(handler)

  useEffect(() => {
    if (!enabled) return
    const listener = (event: DocumentEventMap[K]) => onEvent(event)
    document.addEventListener(type, listener)
    return () => document.removeEventListener(type, listener)
  }, [type, enabled])
}
