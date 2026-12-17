import { Field } from '../../../component/form/Field'
import { describedBy, inputClass } from '../../../component/form/fieldStyle'
import Button from '../../../component/Button'
import { STAFF_LIMITS } from '../../../forms/staff'

export interface StaffFilterValues {
  role: 'supervisor' | 'paralegal' | null
  status: 'active' | 'suspended' | null
}

/** Search (debounced by the caller), role and status of `GET /staff`. Every change is the caller's to put in the URL. */
export default function StaffFilters({
  search,
  onSearch,
  values,
  onChange,
  onClear,
  canClear,
}: {
  search: string
  onSearch: (value: string) => void
  values: StaffFilterValues
  onChange: (patch: Partial<StaffFilterValues>) => void
  onClear: () => void
  canClear: boolean
}) {
  const tooShort = search.trim().length > 0 && search.trim().length < STAFF_LIMITS.searchMin

  return (
    <form
      role="search"
      aria-label="Filter the team"
      onSubmit={(event) => event.preventDefault()}
      className="mb-4 grid grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)_auto] items-start gap-3 tablet:grid-cols-2 phone:grid-cols-1"
    >
      <Field
        id="staff-search"
        label="Search by name or email"
        hint={tooShort ? `Type at least ${STAFF_LIMITS.searchMin} characters to search.` : undefined}
      >
        <input
          id="staff-search"
          type="search"
          value={search}
          maxLength={STAFF_LIMITS.searchMax}
          autoComplete="off"
          onChange={(event) => onSearch(event.target.value)}
          className={inputClass(false)}
          {...describedBy('staff-search', tooShort)}
        />
      </Field>

      <Field id="staff-role" label="Role">
        <select
          id="staff-role"
          value={values.role ?? ''}
          onChange={(event) => onChange({ role: event.target.value === 'supervisor' || event.target.value === 'paralegal' ? event.target.value : null })}
          className={inputClass(false)}
        >
          <option value="">Everyone</option>
          <option value="supervisor">Supervisors</option>
          <option value="paralegal">Paralegals</option>
        </select>
      </Field>

      <Field id="staff-status" label="Status">
        <select
          id="staff-status"
          value={values.status ?? ''}
          onChange={(event) => onChange({ status: event.target.value === 'active' || event.target.value === 'suspended' ? event.target.value : null })}
          className={inputClass(false)}
        >
          <option value="">Any status</option>
          <option value="active">Active</option>
          <option value="suspended">Suspended</option>
        </select>
      </Field>

      {canClear && (
        <div className="self-end phone:self-start">
          <Button onClick={onClear}>Clear filters</Button>
        </div>
      )}
    </form>
  )
}
