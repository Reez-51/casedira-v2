import { useEffect, useRef, useState, type FormEvent } from 'react'
import Button from '../../../component/Button'
import { FormError } from '../../../component/feedback/StateViews'
import { validateNewFocusArea, type CreateFocusAreaBody } from '../../../forms/focusArea'
import type { FieldErrors } from '../../../forms/invite'
import { useAction } from '../../../hooks/useAction'
import { createIdempotencyKeeper, isApiError } from '../../../http'
import { focusAreasApi } from '../../../services/focusAreasApi'
import FocusAreaFields from './FocusAreaFields'
import { nameConflictAsFieldError } from './nameConflict'

/**
 * `POST /focus-areas` (needs manage_focus_areas). One `Idempotency-Key` per form: a double click or a
 * retry after a lost answer creates ONE area; editing the text before retrying gets a new key.
 */
export default function CreateFocusAreaForm({ onCreated }: { onCreated: (name: string) => void }) {
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [clientErrors, setClientErrors] = useState<FieldErrors>({})
  const [keys] = useState(() => createIdempotencyKeeper())
  const formRef = useRef<HTMLFormElement>(null)

  const create = useAction(async (body: CreateFocusAreaBody) => {
    try {
      const area = await focusAreasApi.create(body, keys.current(JSON.stringify(body)))
      keys.done() // the next area is a new thing
      return area
    } catch (error) {
      if (isApiError(error) && error.kind === 'idempotency_key_reused') keys.done()
      throw nameConflictAsFieldError(error)
    }
  })
  const errors: FieldErrors = { ...clientErrors, ...create.fieldErrors }

  const errorCount = Object.keys(errors).length
  useEffect(() => {
    if (errorCount > 0) formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus()
  }, [errorCount])

  function edited(setter: (value: string) => void) {
    return (value: string) => {
      setter(value)
      setClientErrors({})
      create.reset()
    }
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    const check = validateNewFocusArea({ name, description })
    if (!check.body) {
      setClientErrors(check.errors)
      return
    }
    setClientErrors({})
    const area = await create.run(check.body)
    if (area) {
      setName('')
      setDescription('')
      onCreated(area.name)
    }
  }

  return (
    <form
      ref={formRef}
      onSubmit={submit}
      noValidate
      aria-labelledby="new-focus-area-heading"
      className="mb-6 rounded-[16px] border border-line bg-surface p-5 phone:p-4"
    >
      <h2 id="new-focus-area-heading" className="mb-3 text-xl">
        New focus area
      </h2>
      <FocusAreaFields
        idPrefix="new-focus-area"
        name={name}
        description={description}
        onName={edited(setName)}
        onDescription={edited(setDescription)}
        errors={errors}
        disabled={create.pending}
      />
      <div className="mt-4 space-y-3">
        <FormError>{create.error}</FormError>
        <Button type="submit" variant="primary" disabled={create.pending}>
          {create.pending ? 'Creating…' : 'Create focus area'}
        </Button>
      </div>
    </form>
  )
}
