import { useMemo, useState } from 'react'
import { formFieldErrors, type FieldErrors } from '../../../forms/case'

/**
 * The server's `400` details for a form (`useAction().fieldErrors`), ready to show:
 *   - `fields`: on their fields, with list items (`support_ids.3`) folded into the list's own control;
 *   - `unplaced`: about a field this form does not have (shown in the banner so nothing is lost);
 *   - `dismiss(field)`: the person is editing that field, so its old complaint no longer applies.
 * A new answer from the server brings every complaint back, because it is about the new request.
 */
export function useServerErrors(serverDetails: Record<string, string>, formFields: readonly string[]) {
  const normalized = useMemo(() => formFieldErrors(serverDetails), [serverDetails])
  const [dismissed, setDismissed] = useState<{ source: Record<string, string>; fields: readonly string[] }>({
    source: serverDetails,
    fields: [],
  })
  const hidden = dismissed.source === serverDetails ? dismissed.fields : []

  const fields: FieldErrors = {}
  const unplaced: [string, string][] = []
  for (const [field, message] of Object.entries(normalized)) {
    if (message === undefined || hidden.includes(field)) continue
    if (formFields.includes(field)) fields[field] = message
    else unplaced.push([field, message])
  }

  function dismiss(field: string) {
    setDismissed((prev) => {
      const already = prev.source === serverDetails ? prev.fields : []
      return already.includes(field) ? prev : { source: serverDetails, fields: [...already, field] }
    })
  }

  return { fields, unplaced, dismiss }
}
