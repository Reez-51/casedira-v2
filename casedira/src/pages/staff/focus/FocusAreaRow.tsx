import { useEffect, useRef, useState, type FormEvent } from 'react'
import Button from '../../../component/Button'
import { FormError } from '../../../component/feedback/StateViews'
import Pill from '../../../component/Pill'
import { formatDate } from '../../../format'
import { validateFocusAreaEdit, type UpdateFocusAreaBody } from '../../../forms/focusArea'
import type { FieldErrors } from '../../../forms/invite'
import { useAction } from '../../../hooks/useAction'
import type { FocusAreaItem } from '../../../services/focusAreas'
import { focusAreasApi } from '../../../services/focusAreasApi'
import ConfirmPanel from '../team/ConfirmPanel'
import FocusAreaFields from './FocusAreaFields'
import { nameConflictAsFieldError } from './nameConflict'

/**
 * One focus area: what it is, and (for someone with manage_focus_areas) Edit, Retire and Restore, all
 * `PATCH /focus-areas/{id}`. There is no delete: a retired area leaves the public form and cannot be
 * newly assigned, but whoever has it keeps it and old submissions keep their category.
 */
export default function FocusAreaRow({
  area,
  canManage,
  onChanged,
}: {
  area: FocusAreaItem
  canManage: boolean
  /** A sentence for the page's status line. */
  onChanged: (message: string) => void
}) {
  const [mode, setMode] = useState<'view' | 'edit' | 'retire'>('view')
  const [name, setName] = useState(area.name)
  const [description, setDescription] = useState(area.description ?? '')
  const [clientErrors, setClientErrors] = useState<FieldErrors>({})
  const [unchanged, setUnchanged] = useState(false)
  const formRef = useRef<HTMLFormElement>(null)

  const update = useAction(async (body: UpdateFocusAreaBody) => {
    try {
      return await focusAreasApi.update(area.id, body)
    } catch (error) {
      throw nameConflictAsFieldError(error)
    }
  })
  const errors: FieldErrors = { ...clientErrors, ...update.fieldErrors }

  const errorCount = Object.keys(errors).length
  useEffect(() => {
    if (mode === 'edit' && errorCount > 0) formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus()
  }, [mode, errorCount])

  function startEdit() {
    setName(area.name)
    setDescription(area.description ?? '')
    setClientErrors({})
    setUnchanged(false)
    update.reset()
    setMode('edit')
  }

  function edited(setter: (value: string) => void) {
    return (value: string) => {
      setter(value)
      setClientErrors({})
      setUnchanged(false)
      update.reset()
    }
  }

  async function save(event: FormEvent) {
    event.preventDefault()
    const check = validateFocusAreaEdit(area, { name, description })
    if (!check.body) {
      setClientErrors(check.errors)
      setUnchanged(check.unchanged)
      return
    }
    const updated = await update.run(check.body)
    if (updated) {
      setMode('view')
      onChanged(`“${updated.name}” was updated.`)
    }
  }

  async function setActive(active: boolean) {
    const updated = await update.run({ active })
    if (updated) {
      setMode('view')
      onChanged(
        active
          ? `“${updated.name}” was restored. It shows on the public form again.`
          : `“${updated.name}” was retired. It is off the public form; people who already have it keep it.`,
      )
    }
  }

  return (
    <li className="rounded-[14px] border border-line bg-surface p-4">
      {mode === 'edit' ? (
        <form ref={formRef} onSubmit={save} noValidate aria-label={`Edit ${area.name}`}>
          <FocusAreaFields
            idPrefix={`edit-${area.id}`}
            name={name}
            description={description}
            onName={edited(setName)}
            onDescription={edited(setDescription)}
            errors={errors}
            disabled={update.pending}
          />
          <div className="mt-4 space-y-3">
            <FormError>{update.error}</FormError>
            {unchanged && (
              <p role="status" className="text-sm text-mute">
                Nothing has changed.
              </p>
            )}
            <div className="flex flex-wrap gap-2">
              <Button type="submit" variant="primary" disabled={update.pending}>
                {update.pending ? 'Saving…' : 'Save changes'}
              </Button>
              <Button onClick={() => setMode('view')} disabled={update.pending}>
                Cancel
              </Button>
            </div>
          </div>
        </form>
      ) : (
        <>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-base font-semibold break-words">{area.name}</h3>
                <Pill tone={area.active ? 'ok' : 'w'}>{area.active ? 'Active' : 'Retired'}</Pill>
              </div>
              <p className="mt-1 text-sm break-words text-mute">{area.description ?? 'No description.'}</p>
              {area.createdAt && <p className="mt-1 text-xs text-mute">Created {formatDate(area.createdAt)}</p>}
            </div>

            {canManage && mode === 'view' && (
              <div className="flex flex-wrap gap-2 phone:w-full">
                <Button onClick={startEdit} aria-label={`Edit ${area.name}`}>
                  Edit
                </Button>
                {area.active ? (
                  <Button
                    onClick={() => {
                      update.reset()
                      setMode('retire')
                    }}
                    aria-label={`Retire ${area.name}`}
                  >
                    Retire…
                  </Button>
                ) : (
                  <Button onClick={() => setActive(true)} disabled={update.pending} aria-label={`Restore ${area.name}`}>
                    {update.pending ? 'Restoring…' : 'Restore'}
                  </Button>
                )}
              </div>
            )}
          </div>

          {mode === 'view' && update.error && (
            <div className="mt-3">
              <FormError>{update.error}</FormError>
            </div>
          )}

          {mode === 'retire' && (
            <div className="mt-3">
              <ConfirmPanel
                id={`retire-${area.id}`}
                title={`Retire “${area.name}”?`}
                confirmLabel="Retire"
                pendingLabel="Retiring…"
                pending={update.pending}
                error={update.error}
                onConfirm={() => setActive(false)}
                onCancel={() => setMode('view')}
              >
                <p>
                  It disappears from the public case-submission form and cannot be newly given to anyone. People who already have it keep it, and past
                  submissions keep their category.
                </p>
                <p>Nothing is deleted. You can restore it at any time.</p>
              </ConfirmPanel>
            </div>
          )}
        </>
      )}
    </li>
  )
}
