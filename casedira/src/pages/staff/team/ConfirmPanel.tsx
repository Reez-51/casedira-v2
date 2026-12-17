import { useEffect, useRef, type ReactNode } from 'react'
import Button from '../../../component/Button'
import { FormError } from '../../../component/feedback/StateViews'

/**
 * "Are you sure?" for a change that matters, shown in place (not a pop-up). Focus moves to it when
 * it opens, so a keyboard or screen-reader user lands on the question; the confirm button says what
 * it will do ("Suspend Obi"), not "OK".
 */
export default function ConfirmPanel({
  id,
  title,
  children,
  confirmLabel,
  pendingLabel,
  pending,
  error,
  onConfirm,
  onCancel,
  danger = false,
}: {
  id: string
  title: string
  children: ReactNode
  confirmLabel: string
  pendingLabel: string
  pending: boolean
  /** The server's refusal, in words. */
  error?: string
  onConfirm: () => void
  onCancel: () => void
  danger?: boolean
}) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    ref.current?.focus()
  }, [])

  return (
    <div
      ref={ref}
      tabIndex={-1}
      role="group"
      aria-labelledby={`${id}-title`}
      className={`rounded-[14px] border p-4 outline-none focus-visible:ring-2 focus-visible:ring-primary/40 ${danger ? 'border-red-300 bg-bad-soft' : 'border-warn/40 bg-warn-soft'}`}
    >
      <h3 id={`${id}-title`} className="text-base font-semibold">
        {title}
      </h3>
      <div className="mt-1.5 space-y-2 text-sm">{children}</div>
      {error && (
        <div className="mt-3">
          <FormError>{error}</FormError>
        </div>
      )}
      <div className="mt-3 flex flex-wrap gap-2">
        <Button variant="primary" onClick={onConfirm} disabled={pending}>
          {pending ? pendingLabel : confirmLabel}
        </Button>
        <Button onClick={onCancel} disabled={pending}>
          Cancel
        </Button>
      </div>
    </div>
  )
}
