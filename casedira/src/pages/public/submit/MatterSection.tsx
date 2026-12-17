import { SUBMISSION_LIMITS } from '../../../forms/publicSubmission'
import type { PublicFocusArea } from '../../../services/publicFocusAreas'
import { CheckField, FormSection, SelectField, TextAreaField, TextField } from '../Controls'
import CountryField from '../CountryField'
import type { SectionProps } from './AboutYouSection'

/** What happened, where and when. */
export default function MatterSection({
  form,
  set,
  errors,
  disabled,
  areas,
  areasProblem,
  onReloadAreas,
  today,
}: SectionProps & {
  areas: readonly PublicFocusArea[]
  /** Set when the list of focus areas could not be loaded: the question stays, with "not sure". */
  areasProblem: string | null
  onReloadAreas: () => void
  today: string
}) {
  const chosen = areas.find((area) => area.id === form.focusAreaId)

  return (
    <>
      <FormSection title="What happened" description="Tell us in your own words. Plain language is fine.">
        <TextField
          id="matter-title"
          label="A short title"
          hint="For example: My landlord is trying to evict me without notice."
          value={form.title}
          onChange={(title) => set({ title })}
          error={errors['matter.title']}
          maxLength={SUBMISSION_LIMITS.titleMax}
          disabled={disabled}
        />
        <TextAreaField
          id="matter-description"
          label="What happened?"
          hint={`At least ${SUBMISSION_LIMITS.descriptionMin} characters, at most ${SUBMISSION_LIMITS.descriptionMax.toLocaleString('en')}.`}
          value={form.description}
          onChange={(description) => set({ description })}
          error={errors['matter.description']}
          rows={8}
          maxLength={SUBMISSION_LIMITS.descriptionMax}
          disabled={disabled}
        />
        <div>
          <SelectField
            id="matter-focus-area"
            label="What kind of problem is it?"
            optional
            value={form.focusAreaId}
            onChange={(focusAreaId) => set({ focusAreaId })}
            options={areas.map((area) => ({ value: area.id, label: area.name }))}
            placeholder="I am not sure"
            hint={chosen?.description ?? 'If you are not sure, leave it and our staff will decide.'}
            error={errors['matter.focus_area_id']}
            disabled={disabled}
          />
          {areasProblem && (
            <p role="status" className="mt-1 text-sm text-mute">
              The list of problem types could not be loaded ({areasProblem}). You can still send your case with
              &ldquo;I am not sure&rdquo;, or{' '}
              <button type="button" onClick={onReloadAreas} className="font-medium text-brand underline">
                try loading the list again
              </button>
              .
            </p>
          )}
        </div>
        <TextAreaField
          id="matter-other-parties"
          label="Who is on the other side?"
          optional
          hint="People or organizations involved. We use this to check for conflicts of interest."
          value={form.otherParties}
          onChange={(otherParties) => set({ otherParties })}
          error={errors['matter.other_parties']}
          rows={3}
          maxLength={SUBMISSION_LIMITS.otherPartiesMax}
          disabled={disabled}
        />
        <TextField
          id="matter-people-affected"
          label="How many people are affected?"
          optional
          type="text"
          inputMode="numeric"
          value={form.peopleAffected}
          onChange={(peopleAffected) => set({ peopleAffected })}
          error={errors['matter.people_affected']}
          maxLength={7}
          disabled={disabled}
        />
        <TextAreaField
          id="matter-desired-outcome"
          label="What would you like to happen?"
          optional
          value={form.desiredOutcome}
          onChange={(desiredOutcome) => set({ desiredOutcome })}
          error={errors['matter.desired_outcome']}
          rows={3}
          maxLength={SUBMISSION_LIMITS.desiredOutcomeMax}
          disabled={disabled}
        />
        <CheckField
          id="matter-already-in-court"
          checked={form.alreadyInCourt}
          onChange={(alreadyInCourt) => set({ alreadyInCourt })}
          disabled={disabled}
        >
          This is already in court.
        </CheckField>
        <TextAreaField
          id="matter-prior-actions"
          label="What has already been done?"
          optional
          hint="A police report, an earlier lawyer, the court name and case number."
          value={form.priorActions}
          onChange={(priorActions) => set({ priorActions })}
          error={errors['matter.prior_actions']}
          rows={3}
          maxLength={SUBMISSION_LIMITS.priorActionsMax}
          disabled={disabled}
        />
      </FormSection>

      <FormSection
        title="Where and when it happened"
        description="This can be different from where you live. It helps decide who can help."
      >
        <CountryField
          id="incident-country"
          label="Country where it happened"
          value={form.incidentCountry}
          onChange={(incidentCountry) => set({ incidentCountry })}
          error={errors['matter.incident.country']}
          disabled={disabled}
        />
        <TextField
          id="incident-state"
          label="State or region where it happened"
          value={form.incidentState}
          onChange={(incidentState) => set({ incidentState })}
          error={errors['matter.incident.state']}
          maxLength={SUBMISSION_LIMITS.placeMax}
          disabled={disabled}
        />
        <TextField
          id="incident-city"
          label="City or community where it happened"
          optional
          value={form.incidentCity}
          onChange={(incidentCity) => set({ incidentCity })}
          error={errors['matter.incident.city']}
          maxLength={SUBMISSION_LIMITS.placeMax}
          disabled={disabled}
        />
        <TextField
          id="incident-date"
          label="Date it happened"
          optional
          type="date"
          hint="If it happened over a long time, give the date it started."
          value={form.incidentDate}
          onChange={(incidentDate) => set({ incidentDate })}
          error={errors['matter.incident.date']}
          // The browser's date picker refuses a future day. (Typed dates are checked too.)
          max={today}
          disabled={disabled}
        />
        <CheckField
          id="incident-ongoing"
          checked={form.ongoing}
          onChange={(ongoing) => set({ ongoing })}
          disabled={disabled}
        >
          It is still going on.
        </CheckField>
      </FormSection>
    </>
  )
}
