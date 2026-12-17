import type { ReactNode } from 'react'
import { Field } from '../../component/form/Field'
import { describedBy } from '../../component/form/fieldStyle'
import { publicInput } from './controlStyle'

/*
 * The controls the two public forms are made of: a label, the control, a hint and the error for it,
 * with phone-sized inputs. Thin wrappers over the shared `Field`, so a form reads as a list of
 * questions. Optional questions say "(optional)"; every other one is required.
 */

interface Common {
  id: string
  label: string
  hint?: string
  error?: string
  optional?: boolean
  disabled?: boolean
}

export function TextField({
  id,
  label,
  hint,
  error,
  optional,
  disabled,
  value,
  onChange,
  type = 'text',
  autoComplete,
  inputMode,
  maxLength,
  placeholder,
  lowercase = false,
  min,
  max,
}: Common & {
  value: string
  onChange: (value: string) => void
  type?: 'text' | 'email' | 'tel' | 'date' | 'number'
  autoComplete?: string
  inputMode?: 'text' | 'email' | 'tel' | 'numeric' | 'decimal'
  maxLength?: number
  placeholder?: string
  /** Emails, codes: no automatic capital letter, no spell-check. */
  lowercase?: boolean
  /** For `type="date"`: the earliest and latest day the picker offers (`YYYY-MM-DD`). */
  min?: string
  max?: string
}) {
  return (
    <Field id={id} label={label} hint={hint} error={error} optional={optional}>
      <input
        id={id}
        type={type}
        min={min}
        max={max}
        value={value}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value)}
        autoComplete={autoComplete}
        inputMode={inputMode}
        maxLength={maxLength}
        placeholder={placeholder}
        autoCapitalize={lowercase ? 'none' : undefined}
        spellCheck={lowercase ? false : undefined}
        className={publicInput(!!error)}
        {...describedBy(id, !!hint, error)}
      />
    </Field>
  )
}

export function TextAreaField({
  id,
  label,
  hint,
  error,
  optional,
  disabled,
  value,
  onChange,
  rows = 5,
  maxLength,
}: Common & { value: string; onChange: (value: string) => void; rows?: number; maxLength?: number }) {
  return (
    <Field id={id} label={label} hint={hint} error={error} optional={optional}>
      <textarea
        id={id}
        rows={rows}
        value={value}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value)}
        maxLength={maxLength}
        className={publicInput(!!error)}
        {...describedBy(id, !!hint, error)}
      />
    </Field>
  )
}

export function SelectField({
  id,
  label,
  hint,
  error,
  optional,
  disabled,
  value,
  onChange,
  options,
  placeholder = 'Choose one',
  autoComplete,
}: Common & {
  value: string
  onChange: (value: string) => void
  options: readonly { value: string; label: string }[]
  /** The first, empty choice. `null`: no empty choice (the value is always one of the options). */
  placeholder?: string | null
  autoComplete?: string
}) {
  return (
    <Field id={id} label={label} hint={hint} error={error} optional={optional}>
      <select
        id={id}
        value={value}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value)}
        autoComplete={autoComplete}
        className={publicInput(!!error)}
        {...describedBy(id, !!hint, error)}
      >
        {placeholder !== null && <option value="">{placeholder}</option>}
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </Field>
  )
}

/** One tick box. `children` is its label (it may hold a link or a short explanation). */
export function CheckField({
  id,
  checked,
  onChange,
  error,
  invalid = false,
  disabled,
  children,
}: {
  id: string
  checked: boolean
  onChange: (checked: boolean) => void
  error?: string
  /** Marks the box invalid without its own message (the group it belongs to shows the message). */
  invalid?: boolean
  disabled?: boolean
  children: ReactNode
}) {
  return (
    <div>
      <label htmlFor={id} className="flex cursor-pointer items-start gap-3 py-1 text-base">
        <input
          id={id}
          type="checkbox"
          checked={checked}
          disabled={disabled}
          onChange={(event) => onChange(event.target.checked)}
          className="mt-0.5 size-5 shrink-0 accent-primary"
          {...describedBy(id, false, error)}
          aria-invalid={error || invalid ? true : undefined}
        />
        <span className="min-w-0">{children}</span>
      </label>
      {error && (
        <p id={`${id}-error`} className="mt-1 text-sm text-bad">
          {error}
        </p>
      )}
    </div>
  )
}

/** A titled block of questions. The title is an h2 (the page's own h1 comes first). */
export function FormSection({
  title,
  description,
  children,
}: {
  title: string
  description?: ReactNode
  children: ReactNode
}) {
  return (
    <section className="space-y-4 rounded-[14px] border border-line p-5 phone:p-4">
      <div>
        <h2 className="text-xl">{title}</h2>
        {description && <p className="mt-1 text-sm text-mute">{description}</p>}
      </div>
      {children}
    </section>
  )
}

/** A group of related tick boxes or choices, announced as one question. */
export function ChoiceGroup({
  legend,
  hint,
  error,
  id,
  children,
}: {
  legend: string
  hint?: string
  error?: string
  id: string
  children: ReactNode
}) {
  return (
    <fieldset aria-describedby={[hint ? `${id}-hint` : '', error ? `${id}-error` : ''].filter(Boolean).join(' ') || undefined}>
      <legend className="mb-1.5 text-sm font-medium">{legend}</legend>
      {hint && !error && (
        <p id={`${id}-hint`} className="mb-1 text-xs text-mute">
          {hint}
        </p>
      )}
      <div className="space-y-1">{children}</div>
      {error && (
        <p id={`${id}-error`} role="alert" className="mt-1 text-sm text-bad">
          {error}
        </p>
      )}
    </fieldset>
  )
}
