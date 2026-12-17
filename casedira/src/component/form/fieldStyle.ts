/**
 * A text input / textarea / select in the staff app's look (theme tokens, so it flips in dark mode).
 * Use it as the `className` of the raw element: `<input id="x" className={inputClass(!!error)} />`.
 * (The sign-in card pages are always white and use their own fixed colours: see PasswordField.)
 */
export const inputClass = (invalid = false) =>
  `w-full rounded-[10px] border bg-surface px-3 py-2.5 outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 disabled:opacity-60 ${
    invalid ? 'border-bad' : 'border-line'
  }`

/** The ARIA attributes that tie an input to its hint and error text (ids `${id}-hint`, `${id}-error`). */
export function describedBy(id: string, hasHint: boolean, error?: string) {
  return {
    'aria-invalid': error ? (true as const) : undefined,
    'aria-describedby':
      [hasHint && !error ? `${id}-hint` : '', error ? `${id}-error` : ''].filter(Boolean).join(' ') || undefined,
  }
}
