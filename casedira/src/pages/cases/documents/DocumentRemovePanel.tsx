import { useEffect, useRef, useState, type FormEvent } from 'react'
import Button from '../../../component/Button'
import { FormError } from '../../../component/feedback/StateViews'
import { Field } from '../../../component/form/Field'
import { describedBy, inputClass } from '../../../component/form/fieldStyle'
import { DOCUMENT_LIMITS, validateRemoveReason } from '../../../forms/document'
import { errorFor } from '../../../forms/caseFormErrors'
import { useAction } from '../../../hooks/useAction'
import type { CaseDocument } from '../../../services/caseDocuments'
import { caseDocumentsApi } from '../../../services/caseDocumentsApi'
import CaseDangerButton from '../shared/CaseDangerButton'

/**
 * Remove a document = HIDE it, with a reason. The API is explicit: nothing is destroyed, the file and
 * the record stay, it is flagged with who hid it, when and why, it is written to the case history, and
 * from then on only supervisors who may curate documents can see it. There is no restore. So this asks
 * for the reason and says all of that before it does anything.
 */
export default function DocumentRemovePanel({
  caseId,
  doc,
  onRemoved,
  onCancel,
}: {
  caseId: string
  doc: CaseDocument
  onRemoved: (doc: CaseDocument) => void
  onCancel: () => void
}) {
  const [reason, setReason] = useState('')
  const [localError, setLocalError] = useState('')
  const field = useRef<HTMLTextAreaElement>(null)
  const remove = useAction((text: string) => caseDocumentsApi.remove(caseId, doc.id, text))

  // The panel can be far from the button that opened it: take the person to its question.
  useEffect(() => {
    field.current?.focus()
  }, [doc.id])

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const checked = validateRemoveReason(reason)
    setLocalError(checked.errors.reason ?? '')
    if (!checked.body) return field.current?.focus()
    const removed = await remove.run(checked.body.reason)
    if (removed) onRemoved(removed)
  }

  const error = localError || errorFor(remove.fieldErrors, 'reason')

  return (
    <section aria-labelledby="documents-remove-heading" className="rounded-[16px] border border-red-300 bg-red-50 p-5 text-red-800 phone:p-4">
      <h3 id="documents-remove-heading" className="text-lg font-semibold break-words">
        Remove “{doc.originalName}”?
      </h3>
      <p className="mt-1 mb-4 text-sm">
        Nothing is deleted. The file stays on record, marked with who removed it, when and why, and the removal is written to the case history.
        From then on only supervisors who may manage documents can see it or open it. This cannot be undone from here.
      </p>

      <form onSubmit={submit} noValidate aria-busy={remove.pending} className="space-y-3">
        <div className="text-ink">
          <Field id="documents-remove-reason" label="Why is it being removed?" hint={`Required. Up to ${DOCUMENT_LIMITS.removeReasonMax} characters.`} error={error}>
            <textarea
              ref={field}
              id="documents-remove-reason"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              rows={3}
              maxLength={DOCUMENT_LIMITS.removeReasonMax}
              disabled={remove.pending}
              className={inputClass(!!error)}
              {...describedBy('documents-remove-reason', true, error)}
            />
          </Field>
        </div>
        <FormError>{remove.error}</FormError>
        <div className="flex flex-wrap gap-2">
          <CaseDangerButton type="submit" disabled={remove.pending}>
            {remove.pending ? 'Removing…' : 'Remove document'}
          </CaseDangerButton>
          <Button onClick={onCancel} disabled={remove.pending}>
            Keep it
          </Button>
        </div>
      </form>
    </section>
  )
}
