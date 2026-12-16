import { defineParams, param } from '../url'

/**
 * How many cases to ask the server for per page. This is only a request: the page the server
 * returns (`pagination.limit`) is what the UI follows, so a server-side cap does no harm.
 */
export const PAGE_SIZE = 12

/**
 * The shortest search the server accepts: `q` has `minLength: 2` in the API documentation, and
 * a shorter one is a 400. A shorter term is simply not sent (the list stays unfiltered).
 */
export const MIN_SEARCH_LENGTH = 2

/**
 * `?page=2`. The case list page lives in the URL so a refresh keeps it and a link opens the same
 * page. 'push' makes the Back button step through pages. Page 1 is the default, so it is left
 * out of the URL.
 */
export const caseListParams = defineParams('caseList', {
  page: param.int(1, { min: 1, max: 100_000, history: 'push' }),
})
