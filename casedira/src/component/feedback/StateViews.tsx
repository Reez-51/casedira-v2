import Button from '../Button'

/** A request is running. `aria-live` so a screen reader hears it once. */
export function LoadingState({ label = 'Loading…' }: { label?: string }) {
  return (
    <p role="status" className="py-8 text-center text-sm text-mute">
      {label}
    </p>
  )
}

/** A request failed: the sentence for the person, and a way to try again. */
export function ErrorState({
  message,
  onRetry,
  title = 'This could not be loaded',
}: {
  message: string
  onRetry?: () => void
  title?: string
}) {
  return (
    <div role="alert" className="rounded-[14px] border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-800">
      <p className="font-semibold">{title}</p>
      <p className="mt-1">{message}</p>
      {onRetry && (
        <Button size="sm" className="mt-3" onClick={onRetry}>
          Try again
        </Button>
      )}
    </div>
  )
}

/** Something worked: say so, in words. */
export function SuccessNotice({ children }: { children: React.ReactNode }) {
  return (
    <div role="status" className="rounded-[14px] border border-ok/40 bg-ok-soft px-4 py-3 text-sm">
      {children}
    </div>
  )
}

/** A failure that is not a field error (the form stays; this is the banner above the button). */
export function FormError({ children }: { children: React.ReactNode }) {
  if (!children) return null
  return (
    <div role="alert" className="rounded-[14px] border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-800">
      {children}
    </div>
  )
}
