import { useRef, useState, type FormEvent } from 'react'
import Button from '../../../component/Button'
import { FormError } from '../../../component/feedback/StateViews'
import { Field } from '../../../component/form/Field'
import { describedBy, inputClass } from '../../../component/form/fieldStyle'
import { errorFor } from '../../../forms/caseFormErrors'
import { TASK_LIMITS, assigneeLabel, isOverdue, validateCancelReason } from '../../../forms/task'
import { formatDateTime } from '../../../format'
import { useAction } from '../../../hooks/useAction'
import type { CaseTeamMember } from '../../../services/caseTeam'
import type { Task } from '../../../services/tasks'
import { tasksApi } from '../../../services/tasksApi'
import CaseDangerButton from '../shared/CaseDangerButton'
import { TaskDueText, TaskKindPill, TaskStatusPill } from './TaskBadges'
import TaskForm from './TaskForm'

type Mode = 'view' | 'edit' | 'cancel'

/** "Done on 14 Dec 2026, 09:00 by Obi" / "Cancelled on …: the reason". */
function closedLine(task: Task): string | null {
  if (!task.closed || task.status === 'open') return null
  const who = task.closed.by?.fullName ? ` by ${task.closed.by.fullName}` : ''
  const verb = task.status === 'done' ? 'Done' : 'Cancelled'
  const reason = task.status === 'cancelled' && task.closed.reason ? `: ${task.closed.reason}` : ''
  return `${verb} on ${formatDateTime(task.closed.at)}${who}${reason}`
}

/**
 * One task or date of a case. For somebody who may change the case: mark it done, reopen it, change it
 * in place, or cancel it (which needs a reason). Nothing is ever deleted: a task that is no longer
 * needed is cancelled and stays on the record. A done or cancelled task is edited only after it is reopened.
 */
export default function TaskItem({
  caseId,
  task,
  today,
  canChange,
  team,
  userId,
  onChanged,
}: {
  caseId: string
  task: Task
  today: string
  canChange: boolean
  team: readonly CaseTeamMember[]
  userId: string | null
  /** The list should be read again, and the overdue count too; `message` says what happened. */
  onChanged: (message: string) => void
}) {
  const [mode, setMode] = useState<Mode>('view')
  const [reason, setReason] = useState('')
  const [reasonError, setReasonError] = useState('')
  const card = useRef<HTMLLIElement>(null)
  const reasonField = useRef<HTMLTextAreaElement>(null)

  // Done / reopen: one request each, one at a time (a double click sends one).
  const move = useAction(async (to: 'done' | 'open') => (to === 'done' ? tasksApi.complete(caseId, task.id) : tasksApi.reopen(caseId, task.id)))
  const cancel = useAction((text: string) => tasksApi.cancel(caseId, task.id, text))

  // Back to the card, and the focus back on its first button, where the person was.
  function closeForm() {
    setMode('view')
    requestAnimationFrame(() => card.current?.querySelector('button')?.focus())
  }

  async function setStatus(to: 'done' | 'open') {
    const saved = await move.run(to)
    if (saved) onChanged(to === 'done' ? `Marked done: ${task.title}.` : `Reopened: ${task.title}.`)
  }

  async function submitCancel(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const checked = validateCancelReason(reason)
    setReasonError(checked.errors.cancel_reason ?? '')
    if (!checked.body) return reasonField.current?.focus()
    const saved = await cancel.run(checked.body.cancel_reason)
    if (saved) onChanged(`Cancelled: ${task.title}. It stays on the record.`)
  }

  const overdue = isOverdue(task, today)
  const closed = closedLine(task)

  if (mode === 'edit') {
    return (
      <li ref={card} className="rounded-[14px] border border-primary bg-surface p-4">
        <h3 className="mb-3 text-base font-semibold break-words">Change “{task.title}”</h3>
        <TaskForm
          caseId={caseId}
          task={task}
          team={team}
          userId={userId}
          onCancel={closeForm}
          onSaved={(saved) => {
            closeForm()
            onChanged(saved ? `Saved the changes to “${saved.title}”.` : 'Nothing was changed.')
          }}
        />
      </li>
    )
  }

  return (
    <li ref={card} className={`rounded-[14px] border bg-surface p-4 ${overdue ? 'border-red-300' : 'border-line'}`}>
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="min-w-0 text-base font-semibold break-words">{task.title}</h3>
        <TaskKindPill kind={task.kind} />
        <TaskStatusPill status={task.status} />
      </div>

      <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
        <dt className="text-mute">Due</dt>
        <dd className="min-w-0">
          <TaskDueText task={task} today={today} />
        </dd>
        <dt className="text-mute">Assigned to</dt>
        <dd className="min-w-0 break-words">{assigneeLabel(task.assignee, userId)}</dd>
        {task.description && (
          <>
            <dt className="text-mute">Details</dt>
            <dd className="min-w-0 break-words whitespace-pre-wrap">{task.description}</dd>
          </>
        )}
      </dl>

      {closed && <p className="mt-2 text-sm break-words text-mute">{closed}</p>}

      {canChange && mode === 'view' && (
        <div className="mt-3 flex flex-wrap gap-2">
          {task.status === 'open' ? (
            <>
              <Button size="sm" onClick={() => setStatus('done')} disabled={move.pending} aria-label={`Mark done: ${task.title}`}>
                {move.pending ? 'Saving…' : 'Mark done'}
              </Button>
              <Button size="sm" onClick={() => setMode('edit')} disabled={move.pending} aria-label={`Change ${task.title}`}>
                Change
              </Button>
              <Button size="sm" onClick={() => setMode('cancel')} disabled={move.pending} aria-label={`Cancel task: ${task.title}`}>
                Cancel task
              </Button>
            </>
          ) : (
            <Button size="sm" onClick={() => setStatus('open')} disabled={move.pending} aria-label={`Reopen ${task.title}`}>
              {move.pending ? 'Saving…' : 'Reopen'}
            </Button>
          )}
        </div>
      )}
      {mode === 'view' && move.error && (
        <p role="alert" className="mt-2 text-sm text-bad">
          {move.error}
        </p>
      )}

      {mode === 'cancel' && (
        <form
          onSubmit={submitCancel}
          noValidate
          aria-label={`Cancel ${task.title}`}
          aria-busy={cancel.pending}
          className="mt-3 space-y-3 rounded-[12px] border border-red-300 bg-red-50 p-3 text-sm text-red-800"
        >
          <p>
            Cancel <b className="break-words">{task.title}</b>? It is not deleted: it stays on the record as cancelled, with your reason, and can be reopened.
          </p>
          <div className="text-ink">
            <Field
              id={`task-${task.id}-reason`}
              label="Why is it cancelled?"
              hint={`Required. Up to ${TASK_LIMITS.reasonMax} characters.`}
              error={reasonError || errorFor(cancel.fieldErrors, 'cancel_reason')}
            >
              <textarea
                ref={reasonField}
                id={`task-${task.id}-reason`}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                rows={2}
                maxLength={TASK_LIMITS.reasonMax}
                disabled={cancel.pending}
                autoFocus
                className={inputClass(!!(reasonError || errorFor(cancel.fieldErrors, 'cancel_reason')))}
                {...describedBy(`task-${task.id}-reason`, true, reasonError || errorFor(cancel.fieldErrors, 'cancel_reason'))}
              />
            </Field>
          </div>
          <FormError>{cancel.error}</FormError>
          <div className="flex flex-wrap gap-2">
            <CaseDangerButton type="submit" disabled={cancel.pending}>
              {cancel.pending ? 'Cancelling…' : 'Cancel this task'}
            </CaseDangerButton>
            <Button
              onClick={() => {
                cancel.reset()
                setReasonError('')
                setReason('')
                closeForm()
              }}
              disabled={cancel.pending}
            >
              Keep it open
            </Button>
          </div>
        </form>
      )}
    </li>
  )
}
