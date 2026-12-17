import { titleCase } from '../../format.ts'

/**
 * The status words the API documents, as a sentence for the person. Only what the status itself
 * says: no promise about what happens next, because the documentation does not give one. A status
 * this page does not know (the API adds one) is shown as its own name.
 *
 *   submission:   received, under_review, accepted, declined
 *   application:  received, under_review, accepted, not_successful, withdrawn
 */
const SENTENCES = {
  submission: {
    received: 'We have received your submission.',
    under_review: 'Your submission is being reviewed.',
    accepted: 'Your submission was accepted.',
    declined: 'Your submission was declined.',
  },
  application: {
    received: 'We have received your application.',
    under_review: 'Your application is being reviewed.',
    accepted: 'Your application was accepted.',
    not_successful: 'Your application was not successful.',
    withdrawn: 'This application was withdrawn.',
  },
} as const

export type StatusKind = keyof typeof SENTENCES

export function statusSentence(kind: StatusKind, status: string): string {
  const sentences: Record<string, string> = SENTENCES[kind]
  return sentences[status] ?? `Status: ${titleCase(status)}.`
}

/** Accepted is good news; everything else stays neutral (a decline is not a "bad" colour for the person who reads it). */
export const statusTone = (status: string) => (status === 'accepted' ? 'ok' : '')
