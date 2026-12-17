import { useState } from 'react'
import Button from '../../../../component/Button'
import { ErrorState, FormError, LoadingState } from '../../../../component/feedback/StateViews'
import { STAFF_LIMITS, checkFocusSelection, diffIds, focusAreasBody } from '../../../../forms/staff'
import { useAction } from '../../../../hooks/useAction'
import { useResource } from '../../../../hooks/useResource'
import type { AssignedFocusArea, StaffMember } from '../../../../services/staff'
import { focusAreasApi } from '../../../../services/focusAreasApi'
import { staffApi } from '../../../../services/staffApi'

/**
 * `PUT /staff/{id}/focus-areas` REPLACES the whole list: whatever is left unticked is removed. The
 * choices are the active focus areas (`GET /focus-areas?active=true`) plus any retired one the person
 * already has (it may stay, but a retired area cannot be newly given). All or nothing.
 */
export default function FocusEditor({
  member,
  current,
  onSaved,
  onCancel,
}: {
  member: StaffMember
  /** What they have now (`GET /staff/{id}/focus-areas`). */
  current: readonly AssignedFocusArea[]
  onSaved: () => void
  onCancel: () => void
}) {
  const choices = useResource('focus-choices', (signal) => focusAreasApi.list({ active: true }, signal))
  const [before] = useState(() => current.map((area) => area.id))
  const [picked, setPicked] = useState<string[]>(before)

  const save = useAction((ids: readonly string[]) => staffApi.replaceFocusAreas(member.id, ids))

  if (choices.loading && !choices.data) return <LoadingState label="Loading focus areas…" />
  if (!choices.data) return <ErrorState message={choices.error ?? 'The focus areas could not be loaded.'} onRetry={choices.reload} />

  // Active areas first (the server sorts them by name), then the retired ones the person still has.
  const retiredKept = current.filter((area) => !area.active && !choices.data?.some((c) => c.id === area.id))
  const options = [
    ...choices.data.map((area) => ({ id: area.id, name: area.name, description: area.description, retired: false })),
    ...retiredKept.map((area) => ({ id: area.id, name: area.name, description: area.description, retired: true })),
  ]
  const nameOf = (id: string) => options.find((option) => option.id === id)?.name ?? 'a focus area'

  const diff = diffIds(before, picked)
  const tooMany = checkFocusSelection(picked)
  const changed = diff.added.length + diff.removed.length > 0

  function toggle(id: string, on: boolean) {
    setPicked((prev) => (on ? [...prev, id] : prev.filter((x) => x !== id)))
    save.reset()
  }

  async function submit() {
    if (tooMany) return
    const result = await save.run(focusAreasBody(picked).focus_area_ids)
    if (result) onSaved()
  }

  return (
    <div className="space-y-4">
      <p className="text-sm text-mute">
        This <b>replaces</b> {member.fullName}'s whole list: any area you leave unticked is removed from them. You can choose up to {STAFF_LIMITS.focusAreasMax}.
      </p>

      {options.length === 0 ? (
        <p className="text-sm text-mute">There are no focus areas yet. Create one on the Focus areas page first.</p>
      ) : (
        <fieldset>
          <legend className="sr-only">Focus areas for {member.fullName}</legend>
          <ul className="space-y-2">
            {options.map((option) => {
              const id = `focus-${option.id}`
              return (
                <li key={option.id} className="flex items-start gap-2.5">
                  <input
                    id={id}
                    type="checkbox"
                    checked={picked.includes(option.id)}
                    aria-describedby={option.description || option.retired ? `${id}-help` : undefined}
                    onChange={(event) => toggle(option.id, event.target.checked)}
                    className="mt-1 size-4"
                  />
                  <label htmlFor={id} className="min-w-0 text-sm">
                    <span className="font-medium break-words">{option.name}</span>
                    {(option.description || option.retired) && (
                      <span id={`${id}-help`} className="block break-words text-mute">
                        {option.retired && 'Retired: they can keep it, but it cannot be given again once removed. '}
                        {option.description}
                      </span>
                    )}
                  </label>
                </li>
              )
            })}
          </ul>
        </fieldset>
      )}

      {changed && (
        <p role="status" className="text-sm">
          {diff.added.length > 0 && <span>Adding: {diff.added.map(nameOf).join(', ')}. </span>}
          {diff.removed.length > 0 && <span>Removing: {diff.removed.map(nameOf).join(', ')}.</span>}
        </p>
      )}
      {tooMany && <p className="text-sm text-bad">{tooMany}</p>}
      <FormError>{save.error || save.fieldErrors.focus_area_ids}</FormError>

      <div className="flex flex-wrap gap-2">
        <Button variant="primary" onClick={submit} disabled={save.pending || !changed || !!tooMany}>
          {save.pending ? 'Saving…' : 'Save focus areas'}
        </Button>
        <Button onClick={onCancel} disabled={save.pending}>
          Cancel
        </Button>
      </div>
    </div>
  )
}
