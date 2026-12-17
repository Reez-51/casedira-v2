import {
  CONTACT_METHODS,
  RELATIONSHIPS,
  SUBMISSION_LIMITS,
  SUBMITTER_TYPES,
  needsOrganization,
  type ContactMethod,
  type Relationship,
  type SubmissionForm,
  type SubmitterType,
} from '../../../forms/publicSubmission'
import { LANGUAGES } from '../../../forms/publicCountries'
import type { FieldErrors } from '../../../forms/publicFields'
import { CheckField, FormSection, SelectField, TextField } from '../Controls'
import CountryField from '../CountryField'

export interface SectionProps {
  form: SubmissionForm
  set: (patch: Partial<SubmissionForm>) => void
  errors: FieldErrors
  disabled: boolean
}

const LANGUAGE_CHOICES = LANGUAGES.map((language) => ({ value: language.code, label: language.name }))

/** Who is sending this and how to reach them. Every answer here is required unless it says (optional). */
export default function AboutYouSection({ form, set, errors, disabled }: SectionProps) {
  return (
    <FormSection title="About you" description="We use this to contact you about your case.">
      <SelectField
        id="submitter-type"
        label="Who is sending this?"
        value={form.submitterType}
        onChange={(value) => set({ submitterType: value as SubmitterType | '' })}
        options={SUBMITTER_TYPES}
        error={errors['submitter.type']}
        disabled={disabled}
      />
      {needsOrganization(form.submitterType) && (
        <TextField
          id="submitter-organization"
          label="Name of the group or organization"
          value={form.organizationName}
          onChange={(organizationName) => set({ organizationName })}
          error={errors['submitter.organization_name']}
          maxLength={SUBMISSION_LIMITS.nameMax}
          disabled={disabled}
        />
      )}
      <TextField
        id="submitter-name"
        label="Your full name"
        value={form.name}
        onChange={(name) => set({ name })}
        error={errors['submitter.name']}
        autoComplete="name"
        maxLength={SUBMISSION_LIMITS.nameMax}
        disabled={disabled}
      />
      <SelectField
        id="submitter-relationship"
        label="How are you connected to what happened?"
        value={form.relationship}
        onChange={(value) => set({ relationship: value as Relationship | '' })}
        options={RELATIONSHIPS}
        error={errors['submitter.relationship']}
        disabled={disabled}
      />
      <TextField
        id="submitter-email"
        label="Email address"
        type="email"
        value={form.email}
        onChange={(email) => set({ email })}
        error={errors['submitter.email']}
        autoComplete="email"
        inputMode="email"
        lowercase
        maxLength={254}
        disabled={disabled}
      />
      <TextField
        id="submitter-phone"
        label="Phone number, with the country code"
        hint="For example +234 803 555 0142. Spaces are fine."
        type="tel"
        value={form.phone}
        onChange={(phone) => set({ phone })}
        error={errors['submitter.phone']}
        autoComplete="tel"
        inputMode="tel"
        maxLength={32}
        disabled={disabled}
      />
      <SelectField
        id="submitter-contact-method"
        label="How should we contact you?"
        value={form.contactMethod}
        onChange={(value) => set({ contactMethod: value as ContactMethod | '' })}
        options={CONTACT_METHODS}
        error={errors['submitter.preferred_contact_method']}
        disabled={disabled}
      />
      <SelectField
        id="submitter-language"
        label="Language we should use with you"
        optional
        value={form.language}
        onChange={(language) => set({ language })}
        options={LANGUAGE_CHOICES}
        placeholder={null}
        error={errors['submitter.preferred_language']}
        disabled={disabled}
      />
      <CheckField
        id="submitter-safe-message"
        checked={form.safeToLeaveMessage}
        onChange={(safeToLeaveMessage) => set({ safeToLeaveMessage })}
        disabled={disabled}
      >
        It is safe to leave a message or voicemail for me.
      </CheckField>
      <CountryField
        id="submitter-country"
        label="Country where you live"
        value={form.country}
        onChange={(country) => set({ country })}
        error={errors['submitter.country']}
        autoComplete="country"
        disabled={disabled}
      />
      <TextField
        id="submitter-state"
        label="State or region where you live"
        value={form.state}
        onChange={(state) => set({ state })}
        error={errors['submitter.state']}
        autoComplete="address-level1"
        maxLength={SUBMISSION_LIMITS.placeMax}
        disabled={disabled}
      />
      <TextField
        id="submitter-city"
        label="City or community where you live"
        optional
        value={form.city}
        onChange={(city) => set({ city })}
        error={errors['submitter.city']}
        autoComplete="address-level2"
        maxLength={SUBMISSION_LIMITS.placeMax}
        disabled={disabled}
      />
    </FormSection>
  )
}
