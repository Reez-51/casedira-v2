import { TASK_KINDS } from '../../../forms/task'
import { defineParams, param } from '../../../url'

/** How many of a case's tasks to ask for per page (the server's `pagination` is what the screen follows). */
export const CASE_TASKS_PAGE_SIZE = 20

/**
 * The filters of `/cases/:caseId/tasks`, in the URL so a refresh keeps them and a link opens the same
 * view. The keys carry a `caseTask` prefix: `page`, `status` and `kind` belong to other screens' schemas
 * and a key can only have one owner. A status tab is a "tab" (the Back button undoes it), like the page.
 */
export const caseTaskParams = defineParams('caseTasks', {
  caseTaskStatus: param.oneOf(['open', 'done', 'cancelled', 'any'] as const, 'open', { history: 'push' }),
  caseTaskKind: param.oneOf(['any', ...TASK_KINDS] as const, 'any'),
  caseTaskPage: param.int(1, { min: 1, max: 100_000, history: 'push' }),
})
