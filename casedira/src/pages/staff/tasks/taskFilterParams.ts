import { TASK_KINDS } from '../../../forms/task'
import { defineParams, param } from '../../../url'

/** How many tasks to ask for per page (the server's `pagination` is what the screen follows). */
export const TASKS_PAGE_SIZE = 20

/**
 * The filters of `/tasks`, in the URL so a refresh keeps them and a link opens the same view. The view
 * buttons ("My open tasks", "Overdue"...) are shortcuts that set `taskAssigned`, `taskStatus` and
 * `taskDue` together; nothing else is stored. No params at all is "My open tasks".
 *
 * The keys carry a `task` prefix because `page`, `status`, `kind`... belong to other screens' schemas
 * and a key can only have one owner. A view or a page is a "tab" (the Back button undoes it); the type
 * and the sort replace.
 */
export const taskListParams = defineParams('taskList', {
  taskAssigned: param.oneOf(['me', 'none', 'any'] as const, 'me', { history: 'push' }),
  taskStatus: param.oneOf(['open', 'done', 'cancelled', 'any'] as const, 'open', { history: 'push' }),
  taskDue: param.oneOf(['any', 'overdue', 'week'] as const, 'any', { history: 'push' }),
  taskKind: param.oneOf(['any', ...TASK_KINDS] as const, 'any'),
  taskSort: param.oneOf(['due', 'newest'] as const, 'due'),
  taskPage: param.int(1, { min: 1, max: 100_000, history: 'push' }),
})
