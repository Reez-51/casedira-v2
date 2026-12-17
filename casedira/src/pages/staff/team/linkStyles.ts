/**
 * A `<Link>` that looks like a `Button` (same border, radius and padding), for navigation that is a
 * real link: it can be opened in a new tab and read by a screen reader as a link.
 */
export const linkButtonClass = (variant: 'default' | 'primary' = 'default') =>
  `inline-flex items-center justify-center rounded-[10px] border px-3.5 py-2 ${
    variant === 'primary'
      ? 'border-primary bg-primary font-semibold text-white hover:bg-primary-2'
      : 'border-line bg-surface hover:border-brand'
  }`

/** An inline link inside text or a table cell. */
export const textLinkClass = 'font-medium text-brand underline-offset-2 hover:underline'
