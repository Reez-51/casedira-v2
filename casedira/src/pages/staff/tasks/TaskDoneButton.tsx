import Button from '../../../component/Button'
import { useAction } from '../../../hooks/useAction'
import type { Task } from '../../../services/tasks'
import { tasksApi } from '../../../services/tasksApi'

/**
 * "Mark done" for one row (`PATCH /cases/{case_id}/tasks/{id}` with `{ status: "done" }`). A double click
 * sends one request. Whether the person may is the server's call (a paralegal assigned to the case, or a
 * supervisor who may edit every case): a refusal is said under the button, in words.
 */
export default function TaskDoneButton({ task, onDone }: { task: Task; onDone: (message: string) => void }) {
  const done = useAction(() => tasksApi.complete(task.caseId, task.id))

  async function click() {
    if (await done.run()) onDone(`Marked done: ${task.title}.`)
  }

  return (
    <div className="flex flex-col items-start gap-1">
      <Button size="sm" onClick={click} disabled={done.pending} aria-label={`Mark done: ${task.title}`}>
        {done.pending ? 'Saving…' : 'Mark done'}
      </Button>
      {done.error && (
        <span role="alert" className="max-w-[16rem] text-xs text-bad">
          {done.error}
        </span>
      )}
    </div>
  )
}
