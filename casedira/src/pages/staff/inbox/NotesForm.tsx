import { useEffect, useRef, useState, type FormEvent } from 'react'
import Button from '../../../component/Button'
import { FormError } from '../../../component/feedback/StateViews'
import { Field } from '../../../component/form/Field'
import { describedBy, inputClass } from '../../../component/form/fieldStyle'
import { buildNotesPatch, FORM_ERROR, TRIAGE_LIMITS, type FieldErrors, type NotesCurrent, type NotesPatch } from '../../../forms/triage'
import { useAction } from '../../../hooks/useAction'

/**
 * The two texts of a review: the INTERNAL notes (staff only) and the message the person who asked can
 * read when they check on their request. Only what changed is sent, and clearing a box clears the text.
 */
export default function NotesForm({
  id,
  who,
  what,
  current,
  save,
  onSaved,
  disabled,
}: {
  id: string
  /** "submitter" or "applicant": who reads the public message. */
  who: string
  /** "submission" or "application". */
  what: string
  current: NotesCurrent
  save: (body: NotesPatch) => Promise<unknown>
  onSaved: () => void
  disabled: boolean
}) {
  const [reviewNotes, setReviewNotes] = useState(current.review_notes ?? '')
  const [publicMessage, setPublicMessage] = useState(current.public_message ?? '')
  const [errors, setErrors] = useState<FieldErrors>({})
  const formRef = useRef<HTMLFormElement>(null)
  const action = useAction(async (body: NotesPatch) => {
    await save(body)
    return true as const
  })

  useEffect(() => {
    if (Object.keys(errors).length > 0 || Object.keys(action.fieldErrors).length > 0) {
      formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus()
    }
  }, [errors, action.fieldErrors])

  const notesId = `${id}-notes`
  const messageId = `${id}-message`
  const notesError = errors.review_notes ?? action.fieldErrors.review_notes
  const messageError = errors.public_message ?? action.fieldErrors.public_message

  const edited = () => {
    setErrors({})
    action.reset()
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const checked = buildNotesPatch(current, { reviewNotes, publicMessage })
    if (!checked.body) {
      action.reset()
      setErrors(checked.errors)
      return
    }
    setErrors({})
    if (await action.run(checked.body)) onSaved()
  }

  return (
    <form ref={formRef} onSubmit={onSubmit} noValidate aria-busy={action.pending} className="space-y-3.5">
      <fieldset disabled={disabled || action.pending} className="min-w-0 space-y-3.5">
        <Field id={notesId} label="Internal notes" hint={`For staff only. The ${who} never sees them.`} error={notesError}>
          <textarea
            id={notesId}
            value={reviewNotes}
            rows={5}
            maxLength={TRIAGE_LIMITS.reviewNotesMax}
            onChange={(e) => {
              setReviewNotes(e.target.value)
              edited()
            }}
            className={inputClass(!!notesError)}
            {...describedBy(notesId, true, notesError)}
          />
        </Field>

        <Field
          id={messageId}
          label={`Message to the ${who}`}
          hint={`This is what the ${who} reads when they check on their ${what}. Do not put anything private in it.`}
          error={messageError}
        >
          <textarea
            id={messageId}
            value={publicMessage}
            rows={3}
            maxLength={TRIAGE_LIMITS.publicMessageMax}
            onChange={(e) => {
              setPublicMessage(e.target.value)
              edited()
            }}
            className={inputClass(!!messageError)}
            {...describedBy(messageId, true, messageError)}
          />
        </Field>
      </fieldset>

      <FormError>{errors[FORM_ERROR] ?? action.error}</FormError>

      <Button type="submit" variant="primary" disabled={disabled || action.pending} className="phone:w-full">
        {action.pending ? 'Saving…' : 'Save notes'}
      </Button>
    </form>
  )
}
