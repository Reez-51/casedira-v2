/**
 * The CaseDira mark and wordmark, drawn once.
 *
 *   stacked  the arc above the wordmark: the sidebar (its markup is exactly what the sidebar always had)
 *   inline   the arc beside the wordmark: the public website's header and footer (same paths, scaled)
 *
 * Colour comes from `currentColor` (the caller sets `text-brand`). Decorative arc; the wordmark is the text.
 */
function Arc({ width, height, className = '' }: { width: number; height: number; className?: string }) {
  return (
    <svg
      className={className}
      width={width}
      height={height}
      viewBox="0 0 64 36"
      fill="none"
      stroke="currentColor"
      strokeWidth="3"
      strokeLinecap="round"
      aria-hidden="true"
    >
      <path d="M4 30C10 10 26 3 40 6c10 2 17 9 20 20" />
      <path d="M14 30c5-9 14-14 24-13 8 1 12 6 14 13" />
    </svg>
  )
}

export default function BrandLogo({ variant = 'stacked' }: { variant?: 'stacked' | 'inline' }) {
  if (variant === 'inline') {
    return (
      <span className="inline-flex items-center gap-2.5">
        <Arc width={40} height={22} className="shrink-0" />
        <b className="font-display text-[22px]/tight font-bold tracking-[0.06em]">CASEDIRA</b>
      </span>
    )
  }

  return (
    <>
      <Arc width={64} height={36} className="mx-auto mb-1" />
      <b className="font-display text-2xl/tight font-bold tracking-[0.06em]">CASEDIRA</b>
    </>
  )
}
