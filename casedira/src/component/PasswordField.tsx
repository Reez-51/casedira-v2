import { Check, Circle, Eye, EyeOff } from 'lucide-react'
import { useState } from 'react'
import { passwordChecks } from '../forms/password'

/*
 * The password pieces for the white sign-in card (accept an invitation now, reset a password next).
 * The card is white in light AND dark mode, so these use fixed gray/primary/red colours like the
 * sign-in form, not the theme tokens.
 */

const INPUT =
  'w-full rounded-lg border px-3 py-3 pr-11 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 disabled:opacity-60'

/**
 * A password input with a show/hide button and its own error line. Controlled, like the sign-in
 * form's inputs. `autoComplete` should be `new-password` when choosing one, so a password manager
 * offers to generate and save it.
 */
export function PasswordField({
  id,
  label,
  value,
  onChange,
  error,
  describedBy,
  autoComplete = 'new-password',
  disabled = false,
}: {
  id: string
  label: string
  value: string
  onChange: (value: string) => void
  /** Shown under the field; the field is marked invalid for screen readers. */
  error?: string
  /** The id of other text that describes this field (the rules checklist). */
  describedBy?: string
  autoComplete?: 'new-password' | 'current-password'
  disabled?: boolean
}) {
  const [visible, setVisible] = useState(false)
  const errorId = `${id}-error`

  return (
    <div>
      <label htmlFor={id} className="mb-2 block text-sm font-medium text-gray-700">
        {label}
      </label>

      <div className="relative">
        <input
          id={id}
          type={visible ? 'text' : 'password'}
          autoComplete={autoComplete}
          autoCapitalize="none"
          spellCheck={false}
          value={value}
          disabled={disabled}
          onChange={(event) => onChange(event.target.value)}
          aria-invalid={error ? true : undefined}
          aria-describedby={[describedBy, error ? errorId : undefined].filter(Boolean).join(' ') || undefined}
          className={`${INPUT} ${error ? 'border-red-500' : 'border-gray-300'}`}
        />
        <button
          type="button"
          onClick={() => setVisible((shown) => !shown)}
          aria-label={visible ? `Hide ${label.toLowerCase()}` : `Show ${label.toLowerCase()}`}
          aria-pressed={visible}
          disabled={disabled}
          className="absolute inset-y-0 right-0 flex w-11 items-center justify-center rounded-r-lg text-gray-500 hover:text-primary focus-visible:outline-2 focus-visible:outline-primary disabled:opacity-60"
        >
          {visible ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
        </button>
      </div>

      {error && (
        <p id={errorId} className="mt-1.5 text-sm text-red-700">
          {error}
        </p>
      )}
    </div>
  )
}

/** The password policy as a checklist that ticks as the person types. `id` is for `aria-describedby`. */
export function PasswordChecklist({ id, password }: { id: string; password: string }) {
  return (
    <ul id={id} className="mt-2 space-y-1 text-xs text-gray-500" aria-label="Password requirements">
      {passwordChecks(password).map((check) => (
        <li key={check.id} className={`flex items-center gap-1.5 ${check.met ? 'text-green-700' : ''}`}>
          {check.met ? (
            <Check size={14} aria-hidden="true" className="shrink-0" />
          ) : (
            <Circle size={14} aria-hidden="true" className="shrink-0" />
          )}
          {check.label}
          <span className="sr-only">{check.met ? ' (done)' : ' (still needed)'}</span>
        </li>
      ))}
    </ul>
  )
}
