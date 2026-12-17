import { APPLICATION_LIMITS } from '../../../forms/publicApplication'
import type { FieldErrors } from '../../../forms/publicFields'
import { ErrorState, LoadingState } from '../../../component/feedback/StateViews'
import EmptyState from '../../../component/EmptyState'
import type { PublicFocusArea } from '../../../services/publicFocusAreas'
import { CheckField, ChoiceGroup, FormSection } from '../Controls'

/**
 * The areas the person wants to work in, from `GET /public/focus-areas`: 1 to 5. The list is needed to
 * apply, so a failure here is an error with "Try again", not a form that cannot be completed.
 */
export default function FocusAreasSection({
  areas,
  loading,
  problem,
  onReload,
  chosen,
  onChange,
  error,
  disabled,
}: {
  areas: readonly PublicFocusArea[] | undefined
  loading: boolean
  problem: string | null
  onReload: () => void
  chosen: readonly string[]
  onChange: (ids: string[]) => void
  error?: FieldErrors[string]
  disabled: boolean
}) {
  const full = chosen.length >= APPLICATION_LIMITS.focusAreasMax
  const toggle = (id: string, on: boolean) => onChange(on ? [...chosen, id] : chosen.filter((c) => c !== id))

  return (
    <FormSection title="Where you want to work" description="Choose the kinds of cases you would like to help with.">
      {loading && !areas ? (
        <LoadingState label="Loading the list…" />
      ) : problem && !areas ? (
        <>
          <ErrorState title="The list could not be loaded" message={problem} onRetry={onReload} />
          {error && <p className="text-sm text-bad">You need to choose at least one area before you can send.</p>}
        </>
      ) : areas && areas.length === 0 ? (
        <EmptyState>
          There are no areas to choose from right now, so applications cannot be sent yet. Please try again later.
        </EmptyState>
      ) : (
        <ChoiceGroup
          id="apply-focus-areas"
          legend="Areas of work"
          hint={`Choose ${APPLICATION_LIMITS.focusAreasMin} to ${APPLICATION_LIMITS.focusAreasMax}.`}
          error={error}
        >
          {(areas ?? []).map((area) => {
            const checked = chosen.includes(area.id)
            return (
              <CheckField
                key={area.id}
                id={`apply-focus-${area.id}`}
                checked={checked}
                onChange={(on) => toggle(area.id, on)}
                invalid={!!error}
                disabled={disabled || (full && !checked)}
              >
                <span className="font-medium">{area.name}</span>
                {area.description && <span className="block text-sm text-mute">{area.description}</span>}
              </CheckField>
            )
          })}
        </ChoiceGroup>
      )}
    </FormSection>
  )
}
