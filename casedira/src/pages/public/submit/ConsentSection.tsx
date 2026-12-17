import { PRIVACY_NOTICE_VERSION, SUBMISSION_NOTICE_POINTS } from '../../../forms/publicConsent'
import { CheckField, FormSection } from '../Controls'
import type { SectionProps } from './AboutYouSection'

/** What happens to the case, and the two things the person must agree to (both are required by the API). */
export default function ConsentSection({ form, set, errors, disabled }: SectionProps) {
  return (
    <FormSection title="Before you send">
      <div className="rounded-[10px] bg-soft p-4 text-sm">
        <p className="font-semibold">What happens to what you send</p>
        <ul className="mt-2 list-disc space-y-1 pl-5">
          {SUBMISSION_NOTICE_POINTS.map((point) => (
            <li key={point}>{point}</li>
          ))}
        </ul>
        <p className="mt-3 text-xs text-mute">Privacy notice version {PRIVACY_NOTICE_VERSION}</p>
      </div>
      <CheckField
        id="consent-no-lawyer"
        checked={form.acknowledgedNoAttorneyClient}
        onChange={(acknowledgedNoAttorneyClient) => set({ acknowledgedNoAttorneyClient })}
        error={errors['consent.acknowledged_no_attorney_client']}
        disabled={disabled}
      >
        I understand that sending this form does not create a lawyer-client relationship.
      </CheckField>
      <CheckField
        id="consent-contact"
        checked={form.consentToContact}
        onChange={(consentToContact) => set({ consentToContact })}
        error={errors['consent.consent_to_contact']}
        disabled={disabled}
      >
        I agree to be contacted by email and phone about this submission.
      </CheckField>
    </FormSection>
  )
}
