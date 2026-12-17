/**
 * The privacy notice the two public forms show, and the version they send back.
 *
 * The API documents that `consent.version` must equal the server's CURRENT notice version, and that
 * a different one is a `400` with a detail on `consent.version` ("reload the page and show the new
 * notice"). It does NOT publish that version or the notice text anywhere (no endpoint), so:
 *
 *   - PRIVACY_NOTICE_VERSION is the value the document's own sample data uses ("2026-12-v1"). It is
 *     an ASSUMPTION until the firm confirms it. When the notice changes, change it here.
 *   - The points below say only what the API documentation says happens. The firm's real privacy
 *     notice must replace them (and bump the version) before the forms go live.
 */

export const PRIVACY_NOTICE_VERSION = '2026-12-v1'

/** What happens to a case submission, in the documented terms. */
export const SUBMISSION_NOTICE_POINTS: readonly string[] = [
  'The firm\'s staff read what you send and decide what happens next.',
  'We use the email address and phone number you give to contact you about it.',
  'Only a scrambled form of your access code is kept, so it cannot be shown to you again.',
]

/** What happens to a paralegal application, in the documented terms. */
export const APPLICATION_NOTICE_POINTS: readonly string[] = [
  'The firm\'s staff read your application and decide what happens next.',
  'Your referees\' details are stored with it. Nobody is contacted automatically.',
  'Only a scrambled form of your access code is kept, so it cannot be shown to you again.',
]

/** `consent.version` is refused when it is not the current notice: the server's detail names this field. */
export const CONSENT_VERSION_FIELD = 'consent.version'
