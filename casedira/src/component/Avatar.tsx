import type { ReactNode } from 'react'

const SIZES = {
  lg: 'size-12 rounded-full',
  md: 'size-[46px] rounded-[10px] text-sm',
}

export default function Avatar({
  size = 'lg',
  children,
}: {
  size?: keyof typeof SIZES
  children: ReactNode
}) {
  return (
    <span
      className={`grid flex-none place-items-center bg-linear-to-br from-primary-2 to-primary-deep font-bold text-white ${SIZES[size]}`}
    >
      {children}
    </span>
  )
}
