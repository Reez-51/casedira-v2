import { looksLikeEmail } from '../forms/invite.ts'

/*
 * The rules of the public contact form, and how a valid message is handed over. Pure, so unit-tested.
 *
 * There is NO contact endpoint in the API documentation, so nothing is posted anywhere. A valid message
 * becomes a `mailto:` link to the organisation's configured address (see resolveSiteConfig.ts): the
 * person's own email app opens with the message ready, and NOTHING IS SENT until they press Send there.
 * With no address configured, the form says it cannot send. The page never claims a message was delivered.
 */

export const CONTACT_LIMITS = {
  nameMin: 2,
  nameMax: 100,
  emailMax: 254,
  subjectMin: 3,
  subjectMax: 150,
  messageMin: 10,
  messageMax: 1000,
} as const

export interface ContactValues {
  name: string
  email: string
  subject: string
  message: string
}

export type ContactErrors = Partial<Record<keyof ContactValues, string>>

/** Single-line text: tabs and line breaks become spaces, runs of spaces collapse. */
const oneLine = (raw: string) => raw.replace(/\s+/g, ' ').trim()

export function validateContact(values: ContactValues): ContactErrors {
  const errors: ContactErrors = {}
  const name = oneLine(values.name)
  const email = values.email.trim()
  const subject = oneLine(values.subject)
  const message = values.message.trim()

  if (name.length < CONTACT_LIMITS.nameMin) errors.name = 'Enter your name.'
  else if (name.length > CONTACT_LIMITS.nameMax) errors.name = `Use at most ${CONTACT_LIMITS.nameMax} characters.`

  if (email === '') errors.email = 'Enter your email address so we can reply.'
  else if (email.length > CONTACT_LIMITS.emailMax || !looksLikeEmail(email)) errors.email = 'Enter a valid email address, like name@example.org.'

  if (subject.length < CONTACT_LIMITS.subjectMin) errors.subject = 'Add a short subject.'
  else if (subject.length > CONTACT_LIMITS.subjectMax) errors.subject = `Use at most ${CONTACT_LIMITS.subjectMax} characters.`

  if (message.length < CONTACT_LIMITS.messageMin) errors.message = `Write a little more (at least ${CONTACT_LIMITS.messageMin} characters).`
  else if (message.length > CONTACT_LIMITS.messageMax) errors.message = `Keep the message under ${CONTACT_LIMITS.messageMax} characters.`

  return errors
}

/** Some email apps cut a very long link, silently losing the end of the message: refuse rather than truncate. */
export const MAX_MAILTO_LENGTH = 2000

export type Mailto = { url: string } | { error: string }

/**
 * `mailto:<to>?subject=...&body=...`. The subject is one line (a line break there could smuggle in another
 * header); the person's name and email go in the body, where they cannot become headers. `to` comes from
 * configuration and was already validated as a plain address.
 */
export function buildMailto(to: string, values: ContactValues): Mailto {
  const subject = oneLine(values.subject)
  const body = `${values.message.trim()}\n\n--\n${oneLine(values.name)}\n${values.email.trim()}`
  const url = `mailto:${to}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body).replace(/%0A/g, '%0D%0A')}`
  if (url.length > MAX_MAILTO_LENGTH) {
    return { error: 'This message is too long to open in your email app. Shorten it a little and try again.' }
  }
  return { url }
}
