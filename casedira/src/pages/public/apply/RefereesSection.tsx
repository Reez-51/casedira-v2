import { APPLICATION_LIMITS, type RefereeForm } from '../../../forms/publicApplication'
import type { FieldErrors } from '../../../forms/publicFields'
import { FormSection, TextField } from '../Controls'

/** Exactly two people outside the firm. "Nobody is contacted automatically": their details are only stored. */
export default function RefereesSection({
  referees,
  onChange,
  errors,
  disabled,
}: {
  referees: readonly [RefereeForm, RefereeForm]
  onChange: (index: 0 | 1, patch: Partial<RefereeForm>) => void
  errors: FieldErrors
  disabled: boolean
}) {
  return (
    <FormSection
      title="Two referees"
      description="Two people outside the firm who can speak about you. They must be two different people, and neither can be you. Nobody is contacted automatically: we only store their details."
    >
      {([0, 1] as const).map((i) => {
        const referee = referees[i]
        const at = (field: string) => errors[`referees.${i}.${field}`]
        return (
          <fieldset key={i} className="space-y-4 rounded-[10px] border border-line p-4 phone:p-3">
            <legend className="px-1 font-heading text-base font-medium">Referee {i + 1}</legend>
            <TextField
              id={`referee-${i}-name`}
              label="Full name"
              value={referee.fullName}
              onChange={(fullName) => onChange(i, { fullName })}
              error={at('full_name')}
              maxLength={APPLICATION_LIMITS.nameMax}
              disabled={disabled}
            />
            <TextField
              id={`referee-${i}-email`}
              label="Email address"
              type="email"
              value={referee.email}
              onChange={(email) => onChange(i, { email })}
              error={at('email')}
              inputMode="email"
              lowercase
              maxLength={254}
              disabled={disabled}
            />
            <TextField
              id={`referee-${i}-phone`}
              label="Phone number, with the country code"
              optional
              type="tel"
              value={referee.phone}
              onChange={(phone) => onChange(i, { phone })}
              error={at('phone')}
              inputMode="tel"
              maxLength={32}
              disabled={disabled}
            />
            <TextField
              id={`referee-${i}-relationship`}
              label="How do you know them?"
              hint="For example: Former supervisor."
              value={referee.relationship}
              onChange={(relationship) => onChange(i, { relationship })}
              error={at('relationship')}
              maxLength={APPLICATION_LIMITS.refereeRelationshipMax}
              disabled={disabled}
            />
            <TextField
              id={`referee-${i}-organization`}
              label="Their organization"
              optional
              value={referee.organization}
              onChange={(organization) => onChange(i, { organization })}
              error={at('organization')}
              maxLength={APPLICATION_LIMITS.refereeOrganizationMax}
              disabled={disabled}
            />
          </fieldset>
        )
      })}
    </FormSection>
  )
}
