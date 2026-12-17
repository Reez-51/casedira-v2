import Button from '../../../component/Button'
import { AREA_NONE, type SubmissionFilters } from '../../../forms/submissions'
import { CONFLICT_CHECKS, SUBMISSION_SORTS, SUBMISSION_STATUSES } from '../../../services/submissions'
import { CONFLICT_CHECK_LABELS, SORT_LABELS, SUBMISSION_STATUS_LABELS, labelOf } from '../inbox/display'
import { FilterSelect, SearchBox, type FilterOption } from '../inbox/ListControls'

const ANY = (label: string): FilterOption => ({ value: '', label })

const YES_NO = (yes: string, no: string, any: string): FilterOption[] => [ANY(any), { value: 'yes', label: yes }, { value: 'no', label: no }]

/** The inbox's search and filters. The caller owns the state (it lives in the URL). */
export default function SubmissionFilterBar({
  filters,
  focusAreas,
  searchText,
  onSearchText,
  onChange,
  onClear,
  filtering,
}: {
  filters: SubmissionFilters
  focusAreas: readonly { id: string; name: string }[]
  /** What the search box shows (the URL follows 300 ms after the typing stops). */
  searchText: string
  onSearchText: (text: string) => void
  /** Change filters; the caller goes back to page 1 in the same update. */
  onChange: (change: Partial<SubmissionFilters>) => void
  onClear: () => void
  filtering: boolean
}) {
  const knownArea = filters.area === null || filters.area === AREA_NONE || focusAreas.some((a) => a.id === filters.area)
  const areaOptions: FilterOption[] = [
    ANY('Any focus area'),
    { value: AREA_NONE, label: 'Not sure yet (no focus area)' },
    ...focusAreas.map((a) => ({ value: a.id, label: a.name })),
    ...(knownArea ? [] : [{ value: filters.area ?? '', label: 'Another focus area (no longer in use)' }]),
  ]

  return (
    <form role="search" aria-label="Filter submissions" onSubmit={(e) => e.preventDefault()} className="mb-4 space-y-3.5 rounded-[16px] border border-line bg-surface p-4">
      <SearchBox
        id="submissions-search"
        label="Search"
        hint="Name, email, reference or title. At least 2 characters."
        value={searchText}
        onChange={onSearchText}
      />

      <div className="grid grid-cols-[repeat(auto-fill,minmax(170px,1fr))] gap-3">
        <FilterSelect
          id="submissions-status"
          label="Stage"
          value={filters.status ?? ''}
          onChange={(v) => onChange({ status: v || null })}
          options={[ANY('Any stage'), ...SUBMISSION_STATUSES.map((s) => ({ value: s, label: labelOf(SUBMISSION_STATUS_LABELS, s) }))]}
        />
        <FilterSelect
          id="submissions-check"
          label="Conflict check"
          value={filters.check ?? ''}
          onChange={(v) => onChange({ check: v || null })}
          options={[ANY('Any result'), ...CONFLICT_CHECKS.map((c) => ({ value: c, label: labelOf(CONFLICT_CHECK_LABELS, c) }))]}
        />
        <FilterSelect
          id="submissions-urgent"
          label="Urgency"
          value={filters.urgent ?? ''}
          onChange={(v) => onChange({ urgent: v || null })}
          options={YES_NO('Urgent only', 'Not urgent', 'Urgent or not')}
        />
        <FilterSelect
          id="submissions-safety"
          label="Safety concern"
          value={filters.safety ?? ''}
          onChange={(v) => onChange({ safety: v || null })}
          options={YES_NO('Safety concern only', 'No safety concern', 'With or without')}
        />
        <FilterSelect
          id="submissions-area"
          label="Focus area"
          value={filters.area ?? ''}
          onChange={(v) => onChange({ area: v || null })}
          options={areaOptions}
        />
        <FilterSelect
          id="submissions-sort"
          label="Order"
          value={filters.sort}
          onChange={(v) => onChange({ sort: v })}
          options={SUBMISSION_SORTS.map((s) => ({ value: s, label: labelOf(SORT_LABELS, s) }))}
        />
      </div>

      {filtering && (
        <Button onClick={onClear} className="min-h-9">
          Clear filters
        </Button>
      )}
    </form>
  )
}
