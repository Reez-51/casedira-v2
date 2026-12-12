/** Decorative: the percentage is always printed as text next to it. */
export default function ProgressBar({
  value,
  late = false,
  className = '',
}: {
  value: number
  late?: boolean
  className?: string
}) {
  return (
    <div
      aria-hidden="true"
      className={`mb-1 h-1.5 overflow-hidden rounded-[9px] bg-line ${className}`}
    >
      <div
        className={`h-full rounded-[9px] ${late ? 'bg-bad' : 'bg-brand'}`}
        style={{ width: `${value}%` }}
      />
    </div>
  )
}
