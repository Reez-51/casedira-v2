import Pill from '../../../component/Pill'
import { TASK_KIND_LABELS, TASK_STATUS_LABELS, dueText, isDueToday, isOverdue, type TaskDue, type TaskKind, type TaskStatus } from '../../../forms/task'

/**
 * A task's date, unambiguously ("12 Mar 2027 at 09:30", or "No due date"), in red AND with the word
 * "Overdue" when it is open and before today: colour is never the only signal.
 */
export function TaskDueText({ task, today }: { task: TaskDue; today: string }) {
  const overdue = isOverdue(task, today)
  return (
    <span className="inline-flex flex-wrap items-center gap-1.5">
      <span className={overdue ? 'font-semibold text-bad' : task.dueDate ? '' : 'text-mute'}>{dueText(task)}</span>
      {overdue && <Pill tone="b">Overdue</Pill>}
      {isDueToday(task, today) && <Pill tone="w">Due today</Pill>}
    </span>
  )
}

export function TaskKindPill({ kind }: { kind: TaskKind }) {
  return <Pill>{TASK_KIND_LABELS[kind]}</Pill>
}

export function TaskStatusPill({ status }: { status: TaskStatus }) {
  return <Pill tone={status === 'done' ? 'ok' : status === 'cancelled' ? 'w' : ''}>{TASK_STATUS_LABELS[status]}</Pill>
}
