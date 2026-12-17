import { defineParams, param } from '../../../url'

/** Notes asked for per page (the API allows up to 100 and defaults to 20). The server's `pagination` is what the screen follows. */
export const NOTES_PAGE_SIZE = 20

/** The values of the kind filter: every kind of note the API documents, or `all`. */
export const NOTE_FILTER_VALUES = ['all', 'note', 'client_contact', 'court', 'research', 'other'] as const

/**
 * `?notesPage=2&notesKind=court`. The page and the kind filter of the notes list live in the URL, so a
 * refresh keeps them and a link opens the same view. Prefixed because one schema owns each key
 * (`page` belongs to the case list). 'push': the Back button steps through pages. `all` is the default
 * and is left out of the URL.
 */
export const caseNotesParams = defineParams('caseNotes', {
  notesPage: param.int(1, { min: 1, max: 100_000, history: 'push' }),
  notesKind: param.oneOf(NOTE_FILTER_VALUES, 'all', { history: 'push' }),
})
