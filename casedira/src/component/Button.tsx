import type { ButtonHTMLAttributes } from 'react'

const VARIANTS = {
  default: 'border-line bg-surface hover:border-brand',
  /** Neutral, high-contrast (black in light mode, white in dark mode). */
  primary: 'border-ink bg-ink text-surface',
  /** Brand green, for the main "do it" action. */
  accent: 'border-primary bg-primary font-semibold text-white hover:bg-primary-2',
}

const SIZES = {
  md: 'px-3.5 py-2',
  sm: 'px-2.5 py-[3px]',
}

type Props = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: keyof typeof VARIANTS
  size?: keyof typeof SIZES
}

/** `className` is for layout add-ons (margins, alignment), not for overriding variant/size. */
export default function Button({
  variant = 'default',
  size = 'md',
  type = 'button',
  className = '',
  ...rest
}: Props) {
  return (
    <button
      type={type}
      className={`rounded-[10px] border disabled:opacity-60 ${VARIANTS[variant]} ${SIZES[size]} ${className}`}
      {...rest}
    />
  )
}
