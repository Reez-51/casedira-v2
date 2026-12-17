import { UPLOAD_RULES, formatBytes } from '../../http'

/*
 * What the file choosers say about the documented upload limits (`src/http/files.ts`, from the
 * OpenAPI document), so the text on screen can never drift from the rules that are checked.
 */

const submission = UPLOAD_RULES.submission
const application = UPLOAD_RULES.application

/** The browser's file dialog: a convenience filter only (the real checks are `declareFiles` and the server). */
export const SUBMISSION_ACCEPT = '.pdf,.doc,.docx,.txt,image/jpeg,image/png,image/webp,.heic,.heif,audio/*'
export const APPLICATION_ACCEPT = '.pdf,.doc,.docx,image/jpeg,image/png,image/webp,.heic,.heif'

export const SUBMISSION_FILE_HINT = `Up to ${submission.maxFiles} files, ${formatBytes(submission.maxTotalBytes ?? 0)} in total. Documents (PDF, Word, text) and photos up to ${formatBytes(submission.kinds?.document.maxBytes ?? 0)} each, voice recordings up to ${formatBytes(submission.kinds?.audio.maxBytes ?? 0)}.`

export const APPLICATION_FILE_HINT = `Your CV is required. Up to ${application.maxFiles} files, ${formatBytes(application.maxTotalBytes ?? 0)} in total, ${formatBytes(application.application?.maxBytes ?? 0)} each. PDF, Word or a photo (JPEG, PNG, WebP, HEIC).`
