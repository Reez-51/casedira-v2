import { inputClass } from '../../component/form/fieldStyle'

/**
 * The public forms are used on phones. Browsers on iOS zoom the page when a field's text is smaller
 * than 16px, so the inputs here ask for `text-base` on top of the staff look.
 */
export const publicInput = (invalid = false) => `${inputClass(invalid)} text-base`

/** A native file chooser that looks like the rest of the form (the files are listed by the page itself). */
export const FILE_INPUT_CLASS =
  'block w-full min-w-0 text-sm text-mute file:mr-3 file:cursor-pointer file:rounded-[10px] file:border file:border-line file:bg-surface file:px-3.5 file:py-2.5 file:text-base file:font-medium file:text-ink hover:file:border-brand disabled:opacity-60'
