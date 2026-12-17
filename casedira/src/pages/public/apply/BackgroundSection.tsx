import {
  APPLICATION_LIMITS,
  AVAILABILITY_TYPES,
  EDUCATION_LEVELS,
  QUALIFICATIONS,
  availableFromRange,
  type AvailabilityType,
  type EducationLevel,
  type Qualification,
} from '../../../forms/publicApplication'
import { FormSection, SelectField, TextAreaField, TextField } from '../Controls'
import type { ApplySectionProps } from './ApplicantSection'

/** Education, legal qualification, experience and when they could start. */
export default function BackgroundSection({ form, set, errors, disabled, today }: ApplySectionProps & { today: string }) {
  const range = availableFromRange(today)

  return (
    <FormSection title="Your background">
      <SelectField
        id="education-level"
        label="Highest level of education"
        value={form.educationLevel}
        onChange={(value) => set({ educationLevel: value as EducationLevel | '' })}
        options={EDUCATION_LEVELS}
        error={errors['education.level']}
        disabled={disabled}
      />
      <TextField
        id="education-institution"
        label="School or university"
        value={form.institution}
        onChange={(institution) => set({ institution })}
        error={errors['education.institution']}
        maxLength={APPLICATION_LIMITS.institutionMax}
        disabled={disabled}
      />
      <TextField
        id="education-field"
        label="What you studied"
        optional
        value={form.educationField}
        onChange={(educationField) => set({ educationField })}
        error={errors['education.field']}
        maxLength={APPLICATION_LIMITS.fieldOfStudyMax}
        disabled={disabled}
      />
      <TextField
        id="education-year"
        label="Year you finished (or will finish)"
        inputMode="numeric"
        value={form.educationYear}
        onChange={(educationYear) => set({ educationYear })}
        error={errors['education.year']}
        maxLength={4}
        disabled={disabled}
      />

      <SelectField
        id="legal-qualification"
        label="Your legal qualification"
        value={form.qualification}
        onChange={(value) => set({ qualification: value as Qualification | '' })}
        options={QUALIFICATIONS}
        error={errors['legal.qualification']}
        disabled={disabled}
      />
      <TextAreaField
        id="legal-credentials"
        label="Licence or certificate details"
        optional
        hint="A licence or bar number, who awarded it, and the year."
        value={form.credentials}
        onChange={(credentials) => set({ credentials })}
        error={errors['legal.credentials']}
        rows={3}
        maxLength={APPLICATION_LIMITS.credentialsMax}
        disabled={disabled}
      />

      <TextField
        id="experience-years"
        label="Years of experience"
        hint="Use 0 if you are just starting."
        inputMode="numeric"
        value={form.experienceYears}
        onChange={(experienceYears) => set({ experienceYears })}
        error={errors['experience.years']}
        maxLength={2}
        disabled={disabled}
      />
      <TextAreaField
        id="experience-summary"
        label="Tell us about your experience"
        hint={`At least ${APPLICATION_LIMITS.summaryMin} characters.`}
        value={form.experienceSummary}
        onChange={(experienceSummary) => set({ experienceSummary })}
        error={errors['experience.summary']}
        rows={6}
        maxLength={APPLICATION_LIMITS.summaryMax}
        disabled={disabled}
      />

      <SelectField
        id="availability-type"
        label="How much time can you give?"
        value={form.availabilityType}
        onChange={(value) => set({ availabilityType: value as AvailabilityType | '' })}
        options={AVAILABILITY_TYPES}
        error={errors['availability.type']}
        disabled={disabled}
      />
      <TextField
        id="availability-from"
        label="The day you could start"
        optional
        type="date"
        hint="From today, up to two years ahead."
        min={range.min}
        max={range.max}
        value={form.availableFrom}
        onChange={(availableFrom) => set({ availableFrom })}
        error={errors['availability.available_from']}
        disabled={disabled}
      />
    </FormSection>
  )
}
