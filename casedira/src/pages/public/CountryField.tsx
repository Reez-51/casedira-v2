import { useMemo } from 'react'
import { countryOptions } from '../../forms/publicCountries'
import { SelectField } from './Controls'

/** A country chosen by NAME; the form sends the two-letter code the API wants. */
export default function CountryField({
  id,
  label,
  value,
  onChange,
  error,
  hint,
  disabled,
  autoComplete,
}: {
  id: string
  label: string
  value: string
  onChange: (code: string) => void
  error?: string
  hint?: string
  disabled?: boolean
  autoComplete?: string
}) {
  const options = useMemo(() => countryOptions().map((country) => ({ value: country.code, label: country.name })), [])
  return (
    <SelectField
      id={id}
      label={label}
      value={value}
      onChange={onChange}
      options={options}
      placeholder="Choose a country"
      error={error}
      hint={hint}
      disabled={disabled}
      autoComplete={autoComplete}
    />
  )
}
