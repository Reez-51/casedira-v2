import type { ButtonHTMLAttributes } from 'react'

/**
 * The button that confirms something that cannot be undone from the screen (remove a party, hide a
 * document, cancel a task). Red like the app's other error surfaces, never the brand colour, so it is
 * not mistaken for the main action. `className` is for layout add-ons only.
 */
export default function CaseDangerButton({ type = 'button', className = '', ...rest }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type={type}
      className={`rounded-[10px] border border-red-300 bg-red-50 px-3.5 py-2 font-semibold text-red-800 hover:border-red-500 disabled:opacity-60 ${className}`}
      {...rest}
    />
  )
}
