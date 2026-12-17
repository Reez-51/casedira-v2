import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import Button from '../../../component/Button'
import { FormError } from '../../../component/feedback/StateViews'
import { Field } from '../../../component/form/Field'
import { describedBy, inputClass } from '../../../component/form/fieldStyle'
import { errorFor, leftoverErrors, type FieldErrors } from '../../../forms/caseFormErrors'
import {
  EMPTY_TASK_FORM,
  TASK_KINDS,
  TASK_KIND_LABELS,
  TASK_LIMITS,
  assigneeOptions,
  formFromTask,
  isDatedKind,
  isEmptyTaskPatch,
  validateNewTask,
  validateTaskEdit,
  type NewTaskBody,
  type TaskForm as TaskFormState,
  type TaskPatch,
} from '../../../forms/task'
import { useAction } from '../../../hooks/useAction'
import { createIdempotencyKeeper, isApiError } from '../../../http'
import type { CaseTeamMember } from '../../../services/caseTeam'
import type { Task } from '../../../services/tasks'
import { tasksApi } from '../../../services/tasksApi'

/** The fields the form shows: a server error for any other field would otherwise be invisible. */
const SHOWN_FIELDS = ['kind', 'title', 'description', 'due_date', 'due_time', 'assigned_to']

/**
 * Add a task or a date (no `task`), or change one (`task`): the same fields, two requests.
 *
 *  - Adding holds ONE Idempotency-Key for the form, so a double click or a retry after a lost answer
 *    adds one task. An edited form gets a new key (see createIdempotencyKeeper).
 *  - Changing sends ONLY the fields that changed (a null clears description, date, time or assignee).
 *  - Our own check runs first (the documented rules); the server's `400` details land on the same fields.
 */
export default function TaskForm({
  caseId,
  task,
  team,
  userId,
  onSaved,
  onCancel,
}: {
  caseId: string
  task?: Task
  /** The people who work on the case, for "Assigned to". */
  team: readonly CaseTeamMember[]
  userId: string | null
  /** Called with the saved task (`null` when an edit changed nothing). */
  onSaved: (task: Task | null) => void
  onCancel: () => void
}) {
  const [form, setForm] = useState<TaskFormState>(task ? formFromTask(task) : EMPTY_TASK_FORM)
  const [localErrors, setLocalErrors] = useState<FieldErrors>({})
  const [keys] = useState(() => createIdempotencyKeeper())
  const formRef = useRef<HTMLFormElement>(null)
  const prefix = task ? `task-${task.id}` : 'task-new'
  const id = (field: string) => `${prefix}-${field}`

  const add = useAction(async (body: NewTaskBody) => {
    try {
      const saved = await tasksApi.add(caseId, body, keys.current(JSON.stringify(body)))
      keys.done() // the next task is a new thing
      return saved
    } catch (error) {
      if (isApiError(error) && error.kind === 'idempotency_key_reused') keys.done()
      throw error
    }
  })
  const edit = useAction((patch: TaskPatch) => tasksApi.update(caseId, task?.id ?? '', patch))
  const action = task ? edit : add

  const serverErrors = action.fieldErrors
  const errorOf = (field: string) => localErrors[field] ?? errorFor(serverErrors, field)
  const hasErrors = Object.keys(localErrors).length > 0 || Object.keys(serverErrors).length > 0
  useEffect(() => {
    if (hasErrors) formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus()
  }, [hasErrors, localErrors, serverErrors])

  const options = useMemo(() => assigneeOptions({ team, userId, current: task?.assignee ?? null }), [team, userId, task])

  function change<K extends keyof TaskFormState>(key: K, value: TaskFormState[K]) {
    setForm((prev) => ({ ...prev, [key]: value }))
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (task) {
      const checked = validateTaskEdit(task, form)
      setLocalErrors(checked.errors)
      if (!checked.body) return
      // Nothing changed: there is nothing to send.
      if (isEmptyTaskPatch(checked.body)) return onSaved(null)
      const saved = await edit.run(checked.body)
      if (saved) onSaved(saved)
    } else {
      const checked = validateNewTask(form)
      setLocalErrors(checked.errors)
      if (!checked.body) return
      const saved = await add.run(checked.body)
      if (saved) onSaved(saved)
    }
  }

  const pending = action.pending
  const extra = leftoverErrors(serverErrors, SHOWN_FIELDS)
  const dated = isDatedKind(form.kind)

  return (
    <form ref={formRef} onSubmit={submit} noValidate aria-busy={pending} aria-label={task ? `Change ${task.title}` : 'Add a task or date'} className="space-y-4">
      <Field
        id={id('kind')}
        label="What is it?"
        hint="A hearing, deadline, limitation date or meeting always has a date; a task may not."
        error={errorOf('kind')}
      >
        <select
          id={id('kind')}
          value={form.kind}
          onChange={(e) => change('kind', e.target.value as TaskFormState['kind'])}
          disabled={pending}
          className={inputClass(!!errorOf('kind'))}
          {...describedBy(id('kind'), true, errorOf('kind'))}
        >
          {TASK_KINDS.map((kind) => (
            <option key={kind} value={kind}>
              {TASK_KIND_LABELS[kind]}
            </option>
          ))}
        </select>
      </Field>

      <Field id={id('title')} label="Title" error={errorOf('title')}>
        <input
          id={id('title')}
          value={form.title}
          onChange={(e) => change('title', e.target.value)}
          autoComplete="off"
          maxLength={TASK_LIMITS.titleMax}
          disabled={pending}
          className={inputClass(!!errorOf('title'))}
          {...describedBy(id('title'), false, errorOf('title'))}
        />
      </Field>

      <div className="grid grid-cols-2 gap-4 phone:grid-cols-1">
        <Field id={id('date')} label="Date" optional={!dated} error={errorOf('due_date')}>
          <input
            id={id('date')}
            type="date"
            value={form.dueDate}
            min={TASK_LIMITS.firstDate}
            max={TASK_LIMITS.lastDate}
            onChange={(e) =>
              // Clearing the date clears the time too: a time needs a date.
              setForm((prev) => ({ ...prev, dueDate: e.target.value, dueTime: e.target.value ? prev.dueTime : '' }))
            }
            disabled={pending}
            className={inputClass(!!errorOf('due_date'))}
            {...describedBy(id('date'), false, errorOf('due_date'))}
          />
        </Field>

        <Field id={id('time')} label="Time" optional hint="Needs a date." error={errorOf('due_time')}>
          <input
            id={id('time')}
            type="time"
            value={form.dueTime}
            onChange={(e) => change('dueTime', e.target.value)}
            disabled={pending || !form.dueDate}
            className={inputClass(!!errorOf('due_time'))}
            {...describedBy(id('time'), true, errorOf('due_time'))}
          />
        </Field>
      </div>

      <Field id={id('assignee')} label="Assigned to" optional hint="Only somebody who works on this case." error={errorOf('assigned_to')}>
        <select
          id={id('assignee')}
          value={form.assignedTo}
          onChange={(e) => change('assignedTo', e.target.value)}
          disabled={pending}
          className={inputClass(!!errorOf('assigned_to'))}
          {...describedBy(id('assignee'), true, errorOf('assigned_to'))}
        >
          {options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </Field>

      <Field id={id('description')} label="Details" optional error={errorOf('description')}>
        <textarea
          id={id('description')}
          value={form.description}
          onChange={(e) => change('description', e.target.value)}
          rows={3}
          maxLength={TASK_LIMITS.descriptionMax}
          disabled={pending}
          className={inputClass(!!errorOf('description'))}
          {...describedBy(id('description'), false, errorOf('description'))}
        />
      </Field>

      <FormError>{action.error || (extra.length > 0 ? extra.join(' ') : '')}</FormError>

      <div className="flex flex-wrap gap-2">
        <Button type="submit" variant="primary" disabled={pending}>
          {pending ? 'Saving…' : task ? 'Save changes' : 'Add'}
        </Button>
        <Button onClick={onCancel} disabled={pending}>
          Cancel
        </Button>
      </div>
    </form>
  )
}
