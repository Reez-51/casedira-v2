import { Field } from '../../../component/form/Field'
import { describedBy, inputClass } from '../../../component/form/fieldStyle'
import { SEARCH_MAX_LENGTH } from '../../../services/inboxParsing'

/** The search box above a list. The caller debounces it (see useDebouncedSearch). */
export function SearchBox({
  id,
  label,
  hint,
  value,
  onChange,
}: {
  id: string
  label: string
  hint: string
  value: string
  onChange: (value: string) => void
}) {
  return (
    <Field id={id} label={label} hint={hint}>
      <input
        id={id}
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        maxLength={SEARCH_MAX_LENGTH}
        autoComplete="off"
        className={inputClass()}
        {...describedBy(id, true)}
      />
    </Field>
  )
}

export interface FilterOption {
  value: string
  label: string
}

/** One filter of a list: a labelled select. The first option should be the "any" choice (value ''). */
export function FilterSelect({
  id,
  label,
  value,
  options,
  onChange,
}: {
  id: string
  label: string
  value: string
  options: readonly FilterOption[]
  onChange: (value: string) => void
}) {
  return (
    <Field id={id} label={label}>
      <select id={id} value={value} onChange={(e) => onChange(e.target.value)} className={inputClass()}>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </Field>
  )
}
