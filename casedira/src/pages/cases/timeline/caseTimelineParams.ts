import { defineParams, param } from '../../../url'

/** Entries asked for per page (the API defaults to 30, at most 100). The server's `pagination` is what the screen follows. */
export const TIMELINE_PAGE_SIZE = 30

/** `?timelinePage=2`. Prefixed because one schema owns each URL key. 'push': Back steps through pages. */
export const caseTimelineParams = defineParams('caseTimeline', {
  timelinePage: param.int(1, { min: 1, max: 100_000, history: 'push' }),
})
