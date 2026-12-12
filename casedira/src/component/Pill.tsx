import type { ReactNode } from 'react'
import type { Tone } from '../api'

/** `q` = queued for sync. The rest map to a case's `tone` from the API. */
const TONES: Record<Tone | 'q', string> = {
  '': 'bg-white text-[#333]',
  ok: 'bg-ok-soft text-ok',
  w: 'bg-warn-soft text-warn',
  b: 'bg-bad-soft text-bad',
  q: 'bg-warn-soft text-warn',
}

export default function Pill({
  tone = '',
  className = '',
  children,
}: {
  tone?: Tone | 'q'
  className?: string
  children: ReactNode
}) {
  return (
    <span
      className={`rounded-full px-2.5 py-0.5 font-sans text-xs/tight font-semibold whitespace-nowrap ${TONES[tone]} ${className}`}
    >
      {children}
    </span>
  )
}
