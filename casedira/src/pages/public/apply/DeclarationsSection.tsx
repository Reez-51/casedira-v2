import { APPLICATION_LIMITS } from '../../../forms/publicApplication'
import { APPLICATION_NOTICE_POINTS, PRIVACY_NOTICE_VERSION } from '../../../forms/publicConsent'
import { CheckField, FormSection, TextAreaField } from '../Controls'
import type { ApplySectionProps } from './ApplicantSection'

/** The four declarations (all must be ticked) and the privacy notice. */
export default function DeclarationsSection({ form, set, errors, disabled }: ApplySectionProps) {
  return (
    <FormSection title="Before you send" description="All four statements and the privacy notice must be ticked.">
      <CheckField
        id="declaration-truthful"
        checked={form.truthful}
        onChange={(truthful) => set({ truthful })}
        error={errors['declarations.truthful']}
        disabled={disabled}
      >
        Everything I have written is true.
      </CheckField>
      <CheckField
        id="declaration-confidentiality"
        checked={form.confidentiality}
        onChange={(confidentiality) => set({ confidentiality })}
        error={errors['declarations.confidentiality']}
        disabled={disabled}
      >
        I agree to keep client information confidential.
      </CheckField>
      <CheckField
        id="declaration-conflict"
        checked={form.conflictOfInterest}
        onChange={(conflictOfInterest) => set({ conflictOfInterest })}
        error={errors['declarations.conflict_of_interest']}
        disabled={disabled}
      >
        I have told you about any conflict of interest I may have.
      </CheckField>
      <TextAreaField
        id="declaration-conflict-details"
        label="Any conflict of interest to tell us about"
        optional
        value={form.conflictDetails}
        onChange={(conflictDetails) => set({ conflictDetails })}
        error={errors['declarations.conflict_details']}
        rows={3}
        maxLength={APPLICATION_LIMITS.conflictDetailsMax}
        disabled={disabled}
      />
      <CheckField
        id="declaration-background-check"
        checked={form.backgroundCheck}
        onChange={(backgroundCheck) => set({ backgroundCheck })}
        error={errors['declarations.background_check']}
        disabled={disabled}
      >
        I agree to a background check if I am selected.
      </CheckField>

      <div className="rounded-[10px] bg-soft p-4 text-sm">
        <p className="font-semibold">What happens to what you send</p>
        <ul className="mt-2 list-disc space-y-1 pl-5">
          {APPLICATION_NOTICE_POINTS.map((point) => (
            <li key={point}>{point}</li>
          ))}
        </ul>
        <p className="mt-3 text-xs text-mute">Privacy notice version {PRIVACY_NOTICE_VERSION}</p>
      </div>
      <CheckField
        id="consent-privacy"
        checked={form.privacyAccepted}
        onChange={(privacyAccepted) => set({ privacyAccepted })}
        error={errors['consent.privacy_accepted']}
        disabled={disabled}
      >
        I agree to the privacy notice.
      </CheckField>
    </FormSection>
  )
}
