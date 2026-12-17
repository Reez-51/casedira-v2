import { APPLICATION_LIMITS, type ApplicationForm } from '../../../forms/publicApplication'
import { LANGUAGES } from '../../../forms/publicCountries'
import type { FieldErrors } from '../../../forms/publicFields'
import { CheckField, ChoiceGroup, FormSection, TextField } from '../Controls'
import CountryField from '../CountryField'

export interface ApplySectionProps {
  form: ApplicationForm
  set: (patch: Partial<ApplicationForm>) => void
  errors: FieldErrors
  disabled: boolean
}

/** Who is applying, where they are and which languages they speak. */
export default function ApplicantSection({ form, set, errors, disabled }: ApplySectionProps) {
  const toggleLanguage = (code: string, on: boolean) =>
    set({ languages: on ? [...form.languages, code] : form.languages.filter((c) => c !== code) })
  const languageError = errors['applicant.languages']

  return (
    <FormSection title="About you" description="We use this to contact you about your application.">
      <TextField
        id="applicant-name"
        label="Your full name"
        value={form.fullName}
        onChange={(fullName) => set({ fullName })}
        error={errors['applicant.full_name']}
        autoComplete="name"
        maxLength={APPLICATION_LIMITS.nameMax}
        disabled={disabled}
      />
      <TextField
        id="applicant-email"
        label="Email address"
        type="email"
        value={form.email}
        onChange={(email) => set({ email })}
        error={errors['applicant.email']}
        autoComplete="email"
        inputMode="email"
        lowercase
        maxLength={254}
        disabled={disabled}
      />
      <TextField
        id="applicant-phone"
        label="Phone number, with the country code"
        hint="For example +234 803 555 0142. Spaces are fine."
        type="tel"
        value={form.phone}
        onChange={(phone) => set({ phone })}
        error={errors['applicant.phone']}
        autoComplete="tel"
        inputMode="tel"
        maxLength={32}
        disabled={disabled}
      />
      <CountryField
        id="applicant-country"
        label="Country where you live"
        value={form.country}
        onChange={(country) => set({ country })}
        error={errors['applicant.country']}
        autoComplete="country"
        disabled={disabled}
      />
      <TextField
        id="applicant-state"
        label="State or region"
        value={form.state}
        onChange={(state) => set({ state })}
        error={errors['applicant.state']}
        autoComplete="address-level1"
        maxLength={APPLICATION_LIMITS.placeMax}
        disabled={disabled}
      />
      <TextField
        id="applicant-city"
        label="City or community"
        optional
        value={form.city}
        onChange={(city) => set({ city })}
        error={errors['applicant.city']}
        autoComplete="address-level2"
        maxLength={APPLICATION_LIMITS.placeMax}
        disabled={disabled}
      />

      <ChoiceGroup
        id="applicant-languages"
        legend="Languages you speak"
        hint={`Choose up to ${APPLICATION_LIMITS.languagesMax}.`}
        error={languageError}
      >
        <div className="grid grid-cols-2 gap-x-4 phone:grid-cols-1">
          {LANGUAGES.map((language) => (
            <CheckField
              key={language.code}
              id={`applicant-language-${language.code}`}
              checked={form.languages.includes(language.code)}
              onChange={(on) => toggleLanguage(language.code, on)}
              invalid={!!languageError}
              disabled={disabled}
            >
              {language.name}
            </CheckField>
          ))}
        </div>
      </ChoiceGroup>
      <TextField
        id="applicant-other-languages"
        label="Other languages"
        optional
        hint="Their codes of two or three letters, separated by commas. For example: tw, ee"
        value={form.otherLanguages}
        onChange={(otherLanguages) => set({ otherLanguages })}
        lowercase
        maxLength={100}
        disabled={disabled}
      />
    </FormSection>
  )
}
