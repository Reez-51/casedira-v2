import { useState, type FormEvent } from 'react'
import Button from '../../../component/Button'
import { FormError, SuccessNotice } from '../../../component/feedback/StateViews'
import { Field } from '../../../component/form/Field'
import { describedBy, inputClass } from '../../../component/form/fieldStyle'
import { CASE_LIMITS, NOTE_KINDS, validateNote, type FieldErrors, type NoteBody } from '../../../forms/case'
import { useAction } from '../../../hooks/useAction'
import { createIdempotencyKeeper, isApiError } from '../../../http'
import { casesApi } from '../../../services/casesApi'
import { useServerErrors } from '../form/useServerErrors'

/**
 * Add a note (`POST /cases/{id}/notes`). Notes are the legal record of what was done: the API never
 * lets one be edited or deleted, so the form says so, and a mistake is fixed with a correcting note.
 *
 * What is typed stays on the screen only: nothing is written to browser storage. If the note cannot be
 * sent, the text is kept and the reason shown; if the answer is lost, the retry carries the same
 * Idempotency-Key, so the note is added once.
 */
export default function CaseNoteForm({ caseId, onAdded }: { caseId: string; onAdded: () => void }) {
  const [kind, setKind] = useState('note')
  const [body, setBody] = useState('')
  const [occurredAt, setOccurredAt] = useState('')
  const [errors, setErrors] = useState<FieldErrors>({})
  const [added, setAdded] = useState(false)
  const [keys] = useState(() => createIdempotencyKeeper())

  const add = useAction(async (note: NoteBody) => {
    try {
      return await casesApi.addNote(caseId, note, keys.current(JSON.stringify(note)))
    } catch (error) {
      if (isApiError(error) && error.kind === 'idempotency_key_reused') keys.done()
      throw error
    }
  })
  const server = useServerErrors(add.fieldErrors, ['body', 'kind', 'occurred_at'])
  const shown: FieldErrors = { ...server.fields, ...errors }

  function edited(field: 'body' | 'kind' | 'occurred_at') {
    setAdded(false)
    server.dismiss(field)
    setErrors((prev) => ({ ...prev, [field]: undefined }))
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    // `Date.now()` here, in the handler: "at most a day ahead" is judged against the moment of sending.
    const checked = validateNote({ kind, body, occurredAt }, { now: Date.now() })
    if (!checked.body) {
      setErrors(checked.errors)
      setAdded(false)
      add.reset()
      return
    }
    setErrors({})

    const note = await add.run(checked.body)
    if (!note) return // the text stays; the reason is in add.error / add.fieldErrors

    keys.done() // the next note is a new thing
    setBody('')
    setKind('note')
    setOccurredAt('')
    setAdded(true)
    onAdded()
  }

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      autoComplete="off"
      aria-labelledby="case-note-form-heading"
      aria-busy={add.pending}
      className="space-y-4 rounded-[16px] border border-line bg-surface p-5 phone:p-4"
    >
      <div>
        <h2 id="case-note-form-heading" className="text-[20px]">
          Add a note
        </h2>
        <p className="mt-1 text-sm text-mute">
          A note can never be edited or deleted, by anyone: it is the legal record of what was done. To fix a mistake,
          add a correcting note.
        </p>
      </div>

      <div className="grid grid-cols-2 gap-4 phone:grid-cols-1">
        <Field id="note-kind" label="What is it about?" error={shown.kind}>
          <select
            id="note-kind"
            value={kind}
            disabled={add.pending}
            onChange={(e) => {
              setKind(e.target.value)
              edited('kind')
            }}
            className={inputClass(!!shown.kind)}
            {...describedBy('note-kind', false, shown.kind)}
          >
            {NOTE_KINDS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </Field>

        <Field
          id="note-when"
          label="When did it happen?"
          optional
          error={shown.occurred_at}
          hint="Leave it empty for now. Use it for a call or a hearing that took place earlier."
        >
          <input
            id="note-when"
            type="datetime-local"
            value={occurredAt}
            disabled={add.pending}
            onChange={(e) => {
              setOccurredAt(e.target.value)
              edited('occurred_at')
            }}
            className={inputClass(!!shown.occurred_at)}
            {...describedBy('note-when', true, shown.occurred_at)}
          />
        </Field>
      </div>

      <Field
        id="note-body"
        label="The note"
        error={shown.body}
        hint={`${body.trim().length.toLocaleString('en')} of ${CASE_LIMITS.noteBodyMax.toLocaleString('en')} characters.`}
      >
        <textarea
          id="note-body"
          rows={5}
          value={body}
          disabled={add.pending}
          aria-required="true"
          onChange={(e) => {
            setBody(e.target.value)
            edited('body')
          }}
          className={inputClass(!!shown.body)}
          {...describedBy('note-body', true, shown.body)}
        />
      </Field>

      {server.unplaced.length > 0 && (
        <FormError>
          {server.unplaced.map(([field, message]) => (
            <p key={field}>{message}</p>
          ))}
        </FormError>
      )}
      <FormError>{add.error}</FormError>
      {added && <SuccessNotice>The note was added.</SuccessNotice>}

      <Button type="submit" variant="primary" disabled={add.pending}>
        {add.pending ? 'Adding the note…' : 'Add the note'}
      </Button>
    </form>
  )
}
