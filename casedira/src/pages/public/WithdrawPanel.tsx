import { useEffect, useRef } from 'react'
import Button from '../../component/Button'
import { FormError } from '../../component/feedback/StateViews'

/**
 * The confirmation step before an application is withdrawn. Withdrawing "cannot be undone: they would
 * have to apply again", so nothing happens until the person says yes here. It takes focus when it opens.
 */
export default function WithdrawPanel({
  reference,
  pending,
  error,
  onConfirm,
  onCancel,
}: {
  reference: string
  pending: boolean
  error: string
  onConfirm: () => void
  onCancel: () => void
}) {
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    heading.current?.focus()
  }, [])

  return (
    <section aria-labelledby="withdraw-heading" className="space-y-4 rounded-[14px] border border-bad p-5 phone:p-4">
      <h2 id="withdraw-heading" ref={heading} tabIndex={-1} className="text-xl outline-none">
        Withdraw this application?
      </h2>
      <p>
        You are about to withdraw application <strong className="break-all">{reference}</strong>.{' '}
        <strong>This cannot be undone.</strong> If you still want to become a paralegal, you would have to apply
        again.
      </p>
      <FormError>{error}</FormError>
      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          onClick={onConfirm}
          disabled={pending}
          className="rounded-[10px] border border-bad bg-bad-soft px-3.5 py-2 text-base font-semibold text-bad disabled:opacity-60"
        >
          {pending ? 'Withdrawing…' : 'Yes, withdraw my application'}
        </button>
        <Button onClick={onCancel} disabled={pending} className="text-base">
          No, keep my application
        </Button>
      </div>
    </section>
  )
}
