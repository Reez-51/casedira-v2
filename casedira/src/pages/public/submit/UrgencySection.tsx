import { SUBMISSION_LIMITS } from '../../../forms/publicSubmission'
import { CheckField, FormSection, TextAreaField, TextField } from '../Controls'
import type { SectionProps } from './AboutYouSection'

/** Urgency, a deadline and safety. Each follow-up question appears only when its box is ticked. */
export default function UrgencySection({ form, set, errors, disabled, today }: SectionProps & { today: string }) {
  return (
    <FormSection title="Urgency and safety" description="This helps us decide what to look at first.">
      <CheckField
        id="matter-urgent"
        checked={form.isUrgent}
        onChange={(isUrgent) => set({ isUrgent })}
        disabled={disabled}
      >
        This is urgent.
      </CheckField>
      {form.isUrgent && (
        <TextAreaField
          id="matter-urgency-reason"
          label="Why is it urgent?"
          optional
          value={form.urgencyReason}
          onChange={(urgencyReason) => set({ urgencyReason })}
          error={errors['matter.urgency_reason']}
          rows={3}
          maxLength={SUBMISSION_LIMITS.urgencyReasonMax}
          disabled={disabled}
        />
      )}
      <TextField
        id="matter-deadline"
        label="A court date or deadline"
        optional
        type="date"
        hint="Only if there is one. It cannot be in the past."
        min={today}
        value={form.deadlineDate}
        onChange={(deadlineDate) => set({ deadlineDate })}
        error={errors['matter.deadline_date']}
        disabled={disabled}
      />

      <CheckField
        id="matter-safety"
        checked={form.safetyConcern}
        onChange={(safetyConcern) => set({ safetyConcern })}
        disabled={disabled}
      >
        Someone is in immediate danger.
      </CheckField>
      {form.safetyConcern && (
        <>
          <p role="note" className="rounded-[10px] bg-warn-soft px-3 py-2 text-sm">
            We will mark this for same-day triage. This form is not an emergency service: if someone is in
            danger right now, contact your local emergency services first.
          </p>
          <TextAreaField
            id="matter-safety-details"
            label="What is the danger?"
            optional
            value={form.safetyDetails}
            onChange={(safetyDetails) => set({ safetyDetails })}
            error={errors['matter.safety_details']}
            rows={3}
            maxLength={SUBMISSION_LIMITS.safetyDetailsMax}
            disabled={disabled}
          />
        </>
      )}
    </FormSection>
  )
}
