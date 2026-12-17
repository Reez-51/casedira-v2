import type { ReactNode } from 'react'

/** One "label: value" line of a details list. */
export default function DetailRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[160px_1fr] gap-3 border-b border-line py-3 text-sm last:border-b-0 phone:grid-cols-1 phone:gap-0.5">
      <dt className="text-mute">{label}</dt>
      <dd className="min-w-0 break-words">{children}</dd>
    </div>
  )
}
