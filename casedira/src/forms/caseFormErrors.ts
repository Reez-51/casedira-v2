/*
 * Showing the server's field errors (`400 VALIDATION_ERROR`, `details: [{ field, message }]`) on the
 * case forms. Pure, so it is unit-tested.
 */

export type FieldErrors = Partial<Record<string, string>>

/** The message for one field: the server may name it `name` or with a path in front (`body.name`). */
export function errorFor(errors: Readonly<Record<string, string | undefined>>, field: string): string | undefined {
  if (errors[field]) return errors[field]
  const key = Object.keys(errors).find((name) => name.endsWith(`.${field}`))
  return key ? errors[key] : undefined
}

/**
 * The server's messages for fields the form has no input for (e.g. `files.0.mime_type`). They would be
 * invisible otherwise, because a form with field errors shows no banner.
 */
export function leftoverErrors(errors: Readonly<Record<string, string | undefined>>, shownFields: readonly string[]): string[] {
  return Object.entries(errors)
    .filter(([name, message]) => message && !shownFields.some((field) => name === field || name.endsWith(`.${field}`)))
    .map(([, message]) => message as string)
}

/** The result of checking a form: the messages per field, and the request body only when there are none. */
export interface Checked<Body> {
  errors: FieldErrors
  body: Body | null
}
