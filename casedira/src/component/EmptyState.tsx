import type { ReactNode } from 'react'

export default function EmptyState({
  className = '',
  children,
}: {
  className?: string
  children: ReactNode
}) {
  return (
    <div
      className={`rounded-2xl border border-dashed border-line p-[30px] text-center text-mute ${className}`}
    >
      {children}
    </div>
  )
}
