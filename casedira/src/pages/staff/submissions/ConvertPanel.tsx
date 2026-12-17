import { useEffect, useRef, useState } from 'react'
import Button from '../../../component/Button'
import { FormError } from '../../../component/feedback/StateViews'
import { Field } from '../../../component/form/Field'
import { describedBy, inputClass } from '../../../component/form/fieldStyle'
import { checkConvert } from '../../../forms/submissions'
import type { FieldErrors } from '../../../forms/triage'
import { useAction } from '../../../hooks/useAction'
import { createIdempotencyKeeper, isApiError, userMessage } from '../../../http'
import type { ConvertBody, ConvertedCase, Submission } from '../../../services/submissions'
import { submissionsApi } from '../../../services/submissionsApi'
import { useApp } from '../../../state/AppContext'

/**
 * "Turn into a case" (`POST /submissions/{id}/convert`; needs manage_case_submissions AND create_cases).
 * Only an ACCEPTED submission can become a case, and only once. It is a step that cannot be taken back,
 * so it asks first. One idempotency key is held for the attempt: a double click, or a retry after a
 * lost answer, makes ONE case.
 */
export default function ConvertPanel({
  submission: s,
  onCreated,
  onStale,
  disabled,
}: {
  submission: Submission
  onCreated: (created: ConvertedCase) => void
  /** The server said the submission is not in the state we thought (409), in these words: the page reloads it and keeps the sentence. */
  onStale: (message: string) => void
  disabled: boolean
}) {
  const { focusAreas } = useApp()
  const [keys] = useState(() => createIdempotencyKeeper())
  const [confirming, setConfirming] = useState(false)
  const [areaId, setAreaId] = useState('')
  const [errors, setErrors] = useState<FieldErrors>({})
  const boxRef = useRef<HTMLDivElement>(null)

  const action = useAction(async (body: ConvertBody) => {
    try {
      // The same attempt keeps its key; a different body (another focus area) is a new attempt.
      const created = await submissionsApi.convert(s.id, body, keys.current(`${s.id}:${JSON.stringify(body)}`))
      keys.done()
      return created
    } catch (error) {
      if (isApiError(error) && error.kind === 'idempotency_key_reused') keys.done()
      if (isApiError(error) && error.kind === 'conflict') onStale(userMessage(error))
      throw error
    }
  })

  // Opening the question moves the reader to it.
  useEffect(() => {
    if (confirming) boxRef.current?.focus()
  }, [confirming])

  const hasFocusArea = s.focus_area !== null
  const areaError = errors.focus_area_id ?? action.fieldErrors.focus_area_id

  async function create() {
    const checked = checkConvert({ hasFocusArea, focusAreaId: areaId })
    if (!checked.body) {
      action.reset()
      setErrors(checked.errors)
      return
    }
    setErrors({})
    const created = await action.run(checked.body)
    if (created) {
      setConfirming(false)
      onCreated(created)
    }
  }

  if (!confirming) {
    return (
      <div className="space-y-3">
        <p className="text-sm">It has been accepted. The next step is to make it a case that a paralegal can work on.</p>
        <Button
          variant="primary"
          disabled={disabled}
          onClick={() => {
            action.reset()
            setConfirming(true)
          }}
          className="phone:w-full"
        >
          Turn into a case…
        </Button>
      </div>
    )
  }

  return (
    <div ref={boxRef} tabIndex={-1} role="group" aria-labelledby="convert-title" aria-busy={action.pending} className="space-y-3.5 outline-none">
      <h3 id="convert-title" className="font-semibold">
        Create a case from {s.reference}?
      </h3>
      <p className="text-sm">
        A new case is made from this submission: what the person wrote is copied word for word. The case starts open with nobody assigned, so
        assign people next. The submission becomes “Converted”, and it can become only one case. This cannot be undone here.
      </p>

      {!hasFocusArea && (
        <Field
          id="convert-area"
          label="Focus area for the case"
          hint="The person was not sure, so you decide. Only focus areas in use are listed."
          error={areaError}
        >
          <select
            id="convert-area"
            value={areaId}
            onChange={(e) => {
              setAreaId(e.target.value)
              setErrors({})
              action.reset()
            }}
            disabled={action.pending}
            className={inputClass(!!areaError)}
            {...describedBy('convert-area', true, areaError)}
          >
            <option value="">Choose a focus area…</option>
            {focusAreas.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
        </Field>
      )}

      <FormError>{action.error}</FormError>

      <div className="flex flex-wrap gap-2">
        <Button variant="primary" onClick={create} disabled={action.pending || disabled} className="phone:w-full">
          {action.pending ? 'Creating the case…' : 'Yes, create the case'}
        </Button>
        <Button onClick={() => setConfirming(false)} disabled={action.pending} className="phone:w-full">
          Cancel
        </Button>
      </div>
    </div>
  )
}
