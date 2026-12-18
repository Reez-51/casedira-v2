import type { ReactNode } from 'react'
import { Link, type To } from 'react-router-dom'

const VARIANTS = {
  /** The brand fill with white text: the one main action of a section. */
  primary:
    'border-primary bg-primary text-white shadow-button hover:-translate-y-px hover:border-primary-2 hover:bg-primary-2',
  secondary:
    'border-line bg-surface text-ink shadow-[0_1px_2px_rgb(0_0_0/0.05)] hover:-translate-y-px hover:border-brand/50 hover:text-brand',
  /** For text-like actions in a header or footer. */
  ghost: 'border-transparent text-ink hover:bg-soft',
  /** On the dark brand gradient (always white, in both themes): the main action. */
  light: 'border-white bg-white text-primary shadow-sm hover:-translate-y-px hover:bg-white/90',
  /** On the dark brand gradient: the quieter action. */
  outlineLight: 'border-white/40 text-white hover:-translate-y-px hover:bg-white/10',
}

const SIZES = {
  md: 'px-4 py-2.5 text-sm',
  lg: 'px-7 py-3.5 text-[15px]',
}

/**
 * A link that looks like `Button`: for navigation (a `<button>` is for doing something on the page).
 * `to` is a route (a path or a location with a hash); `href` is for a same-page `#anchor` or another site.
 * `className` is for layout add-ons (width, margin), not for changing the look.
 */
export default function LinkButton({
  to,
  href,
  variant = 'primary',
  size = 'md',
  className = '',
  children,
  ...rest
}: {
  to?: To
  href?: string
  variant?: keyof typeof VARIANTS
  size?: keyof typeof SIZES
  className?: string
  children: ReactNode
} & Omit<React.AnchorHTMLAttributes<HTMLAnchorElement>, 'href' | 'className'>) {
  const classes = `inline-flex items-center justify-center gap-2 rounded-[12px] border font-semibold whitespace-nowrap transition duration-200 active:translate-y-0 ${VARIANTS[variant]} ${SIZES[size]} ${className}`
  if (to !== undefined) {
    return (
      <Link to={to} className={classes} {...rest}>
        {children}
      </Link>
    )
  }
  return (
    <a href={href} className={classes} {...rest}>
      {children}
    </a>
  )
}
