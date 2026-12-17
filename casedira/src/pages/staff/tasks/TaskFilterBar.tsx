import { Field } from '../../../component/form/Field'
import { inputClass } from '../../../component/form/fieldStyle'
import {
  TASK_KINDS,
  TASK_KIND_LABELS,
  TASK_STATUS_LABELS,
  TASK_VIEWS,
  TASK_VIEW_LABELS,
  VIEW_PRESETS,
  type TaskFilters,
  type TaskView,
} from '../../../forms/task'

/**
 * The view buttons and the filters of the Tasks page. The buttons are shortcuts: pressing one sets the
 * filters below it, and a custom mix of filters lights none. "Overdue" always means open, so the status
 * filter shows "Open" and is locked while it is on.
 */
export default function TaskFilterBar({
  filters,
  view,
  onView,
  onChange,
}: {
  filters: TaskFilters
  view: TaskView | null
  onView: (view: TaskView) => void
  onChange: (patch: Partial<TaskFilters>) => void
}) {
  const overdue = filters.due === 'overdue'

  return (
    <div className="mb-5 space-y-4">
      <div role="group" aria-label="Show" className="flex flex-wrap gap-2">
        {TASK_VIEWS.map((v) => (
          <button
            key={v}
            type="button"
            aria-pressed={view === v}
            onClick={() => onView(v)}
            className="rounded-full border border-mute/50 bg-surface px-4 py-1.5 text-sm hover:border-brand aria-pressed:border-primary aria-pressed:bg-primary aria-pressed:font-semibold aria-pressed:text-white"
          >
            {TASK_VIEW_LABELS[v]}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-[repeat(auto-fit,minmax(10.5rem,1fr))] gap-3">
        <Field id="tasks-assigned" label="Assigned to">
          <select
            id="tasks-assigned"
            value={filters.assigned}
            onChange={(e) => onChange({ assigned: e.target.value as TaskFilters['assigned'] })}
            className={inputClass()}
          >
            <option value="any">Anyone</option>
            <option value="me">Me</option>
            <option value="none">Nobody (not assigned)</option>
          </select>
        </Field>

        <Field id="tasks-status" label="Status" hint={overdue ? 'Overdue tasks are always open.' : undefined}>
          <select
            id="tasks-status"
            value={overdue ? 'open' : filters.status}
            disabled={overdue}
            onChange={(e) => onChange({ status: e.target.value as TaskFilters['status'] })}
            className={inputClass()}
            aria-describedby={overdue ? 'tasks-status-hint' : undefined}
          >
            <option value="any">Any status</option>
            <option value="open">{TASK_STATUS_LABELS.open}</option>
            <option value="done">{TASK_STATUS_LABELS.done}</option>
            <option value="cancelled">{TASK_STATUS_LABELS.cancelled}</option>
          </select>
        </Field>

        <Field id="tasks-due" label="Due">
          <select
            id="tasks-due"
            value={filters.due}
            onChange={(e) => {
              const due = e.target.value as TaskFilters['due']
              // Overdue is open by definition; leaving it keeps the status it forced.
              onChange(due === 'overdue' ? { due, status: VIEW_PRESETS.overdue.status } : { due })
            }}
            className={inputClass()}
          >
            <option value="any">Any date (and no date)</option>
            <option value="overdue">Overdue (before today)</option>
            <option value="week">Next 7 days</option>
          </select>
        </Field>

        <Field id="tasks-kind" label="Type">
          <select
            id="tasks-kind"
            value={filters.kind}
            onChange={(e) => onChange({ kind: e.target.value as TaskFilters['kind'] })}
            className={inputClass()}
          >
            <option value="any">All types</option>
            {TASK_KINDS.map((kind) => (
              <option key={kind} value={kind}>
                {TASK_KIND_LABELS[kind]}
              </option>
            ))}
          </select>
        </Field>

        <Field id="tasks-sort" label="Order">
          <select
            id="tasks-sort"
            value={filters.sort}
            onChange={(e) => onChange({ sort: e.target.value as TaskFilters['sort'] })}
            className={inputClass()}
          >
            <option value="due">Nearest date first</option>
            <option value="newest">Recently added first</option>
          </select>
        </Field>
      </div>
    </div>
  )
}
