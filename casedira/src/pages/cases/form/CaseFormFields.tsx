import type { ReactNode } from 'react'
import { Field } from '../../../component/form/Field'
import { describedBy, inputClass } from '../../../component/form/fieldStyle'
import {
  CASE_LIMITS,
  CLIENT_TYPES,
  CONTACT_METHODS,
  ORGANISATION_CLIENT_TYPES,
  type CaseBoolKey,
  type CaseFormValues,
  type CaseTextKey,
  type FieldErrors,
} from '../../../forms/case'
import { countryName } from '../caseCountry'

export interface FocusAreaChoice {
  id: string
  name: string
  /** A focus area the case has but that has been retired: shown so it can stay, never offered for another case. */
  retired?: boolean
}

interface FormContext {
  /** Makes the control ids unique when two forms are on one page. */
  idPrefix: string
  values: CaseFormValues
  errors: FieldErrors
  disabled: boolean
  onChange: <K extends keyof CaseFormValues>(key: K, value: CaseFormValues[K]) => void
}

function TextControl({
  f,
  name,
  label,
  hint,
  optional = false,
  type = 'text',
  rows,
  max,
  inputMode,
  extra,
}: {
  f: FormContext
  name: CaseTextKey
  label: string
  hint?: string
  optional?: boolean
  type?: 'text' | 'email' | 'tel' | 'date'
  /** Present = a multi-line box. */
  rows?: number
  /** The documented length limit: shown as a count under a multi-line box. */
  max?: number
  inputMode?: 'numeric' | 'tel' | 'email'
  extra?: { maxLength?: number; upper?: boolean; maxDate?: string }
}) {
  const id = `${f.idPrefix}-${name}`
  const error = f.errors[name]
  const value = f.values[name]
  const count = rows && max ? `${value.trim().length} of ${max.toLocaleString('en')} characters.` : ''
  const shownHint = [hint, count].filter(Boolean).join(' ') || undefined
  const common = {
    id,
    value,
    disabled: f.disabled,
    className: inputClass(!!error),
    'aria-required': optional ? undefined : (true as const),
    ...describedBy(id, !!shownHint, error),
  }

  return (
    <Field id={id} label={label} hint={shownHint} error={error} optional={optional}>
      {rows ? (
        <textarea {...common} rows={rows} onChange={(e) => f.onChange(name, e.target.value)} />
      ) : (
        <input
          {...common}
          type={type}
          inputMode={inputMode}
          maxLength={extra?.maxLength}
          max={extra?.maxDate}
          autoCapitalize={type === 'email' ? 'none' : undefined}
          onChange={(e) => f.onChange(name, extra?.upper ? e.target.value.toUpperCase() : e.target.value)}
        />
      )}
    </Field>
  )
}

function Choice({
  f,
  name,
  label,
  hint,
  options,
  placeholder,
}: {
  f: FormContext
  name: CaseTextKey
  label: string
  hint?: string
  options: readonly { value: string; label: string }[]
  /** The first, empty option ("Choose a focus area"). Leave out when there is always a valid choice. */
  placeholder?: string
}) {
  const id = `${f.idPrefix}-${name}`
  const error = f.errors[name]
  return (
    <Field id={id} label={label} hint={hint} error={error}>
      <select
        id={id}
        value={f.values[name]}
        disabled={f.disabled}
        aria-required="true"
        className={inputClass(!!error)}
        onChange={(e) => f.onChange(name, e.target.value)}
        {...describedBy(id, !!hint, error)}
      >
        {placeholder && <option value="">{placeholder}</option>}
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </Field>
  )
}

function Check({ f, name, label, hint }: { f: FormContext; name: CaseBoolKey; label: string; hint?: string }) {
  const id = `${f.idPrefix}-${name}`
  return (
    <div className="self-start py-1">
      <label htmlFor={id} className="flex items-start gap-2.5">
        <input
          id={id}
          type="checkbox"
          checked={f.values[name]}
          disabled={f.disabled}
          onChange={(e) => f.onChange(name, e.target.checked)}
          aria-describedby={hint ? `${id}-hint` : undefined}
          className="mt-1 size-4 accent-primary"
        />
        <span>{label}</span>
      </label>
      {hint && (
        <p id={`${id}-hint`} className="mt-1 ml-[26px] text-xs text-mute">
          {hint}
        </p>
      )}
    </div>
  )
}

function Group({ legend, note, children }: { legend: string; note?: string; children: ReactNode }) {
  return (
    <fieldset className="min-w-0 rounded-[16px] border border-line bg-surface p-5 phone:p-4">
      <legend className="px-1 font-heading text-[17px] font-medium">{legend}</legend>
      {note && <p className="mb-3 text-sm text-mute">{note}</p>}
      <div className="grid grid-cols-2 gap-4 phone:grid-cols-1">{children}</div>
    </fieldset>
  )
}

/** A control that takes the whole row (the long texts). */
const Wide = ({ children }: { children: ReactNode }) => <div className="col-span-2 phone:col-span-1">{children}</div>

/**
 * Every field of a case, in groups. The new-case form and the edit form are the same fields (the API
 * documents one set for `POST /cases` and `PATCH /cases/{id}`), so they share this. It only draws
 * controls: the values, the checks and the saving belong to the page that holds the form.
 */
export default function CaseFormFields({
  idPrefix,
  values,
  errors,
  disabled,
  focusAreas,
  today,
  onChange,
}: FormContext & {
  focusAreas: readonly FocusAreaChoice[]
  /** `YYYY-MM-DD`, the browser's today: the latest incident date. */
  today: string
}) {
  const f: FormContext = { idPrefix, values, errors, disabled, onChange }
  const L = CASE_LIMITS
  const organisation = ORGANISATION_CLIENT_TYPES.includes(values.client_type)

  const clientCountry = countryName(values.client_country)
  const incidentCountry = countryName(values.incident_country)

  return (
    <div className="space-y-5">
      <Group legend="The case">
        <Wide>
          <TextControl
            f={f}
            name="title"
            label="Title"
            hint={`A short label the team will recognise, at least ${L.titleMin} characters.`}
          />
        </Wide>
        <Wide>
          <Choice
            f={f}
            name="focus_area_id"
            label="Focus area"
            hint="It decides which paralegals see the case. Only focus areas in use are offered."
            placeholder="Choose a focus area"
            options={focusAreas.map((a) => ({ value: a.id, label: a.retired ? `${a.name} (retired)` : a.name }))}
          />
        </Wide>
        <Wide>
          <TextControl
            f={f}
            name="description"
            label="What happened"
            rows={6}
            max={L.descriptionMax}
            hint={`The facts, in the client's own words where you can. At least ${L.descriptionMin} characters.`}
          />
        </Wide>
      </Group>

      <Group legend="The client">
        <Choice f={f} name="client_type" label="Who is the client?" options={CLIENT_TYPES} />
        {organisation && <TextControl f={f} name="organization_name" label="Name of the group or organisation" />}
        <TextControl f={f} name="client_name" label="Client's name" hint="Who we speak to about this case." />
        <TextControl
          f={f}
          name="client_email"
          label="Email address"
          type="email"
          optional
          hint="The client needs an email address or a phone number."
        />
        <TextControl
          f={f}
          name="client_phone"
          label="Phone number"
          type="tel"
          inputMode="tel"
          optional
          hint="With the country code, for example +234 803 555 0142."
        />
        <Choice f={f} name="preferred_contact_method" label="Best way to reach the client" options={CONTACT_METHODS} />
        <TextControl
          f={f}
          name="preferred_language"
          label="Language"
          hint="A language code such as en, fr or yo."
          extra={{ maxLength: 8 }}
        />
        <Wide>
          <Check
            f={f}
            name="safe_to_leave_message"
            label="It is safe to leave a message"
            hint="Leave this unticked if other people may see the phone or read the messages."
          />
        </Wide>
        <TextControl
          f={f}
          name="client_country"
          label="Country where the client lives"
          hint={clientCountry ?? 'Two letters, for example NG for Nigeria.'}
          extra={{ maxLength: 2, upper: true }}
        />
        <TextControl f={f} name="client_state" label="State or region where the client lives" />
        <TextControl f={f} name="client_city" label="City or town where the client lives" optional />
      </Group>

      <Group legend="The incident">
        <TextControl
          f={f}
          name="incident_date"
          label="When it happened"
          type="date"
          optional
          hint="Leave it empty if you are not sure. It cannot be in the future."
          extra={{ maxDate: today }}
        />
        <Check f={f} name="incident_ongoing" label="It is still going on" />
        <TextControl
          f={f}
          name="incident_country"
          label="Country where it happened"
          hint={incidentCountry ?? 'Two letters. This decides which law applies, and is often not where the client lives.'}
          extra={{ maxLength: 2, upper: true }}
        />
        <TextControl f={f} name="incident_state" label="State or region where it happened" />
        <TextControl f={f} name="incident_city" label="City or town where it happened" optional />
        <Wide>
          <TextControl
            f={f}
            name="other_parties"
            label="Other people or organisations involved"
            optional
            rows={3}
            max={L.otherPartiesMax}
            hint="Names on the other side."
          />
        </Wide>
        <Wide>
          <Check f={f} name="already_in_court" label="The matter is already in court" />
        </Wide>
        <Wide>
          <TextControl
            f={f}
            name="prior_actions"
            label="What has been done already"
            optional
            rows={3}
            max={L.priorActionsMax}
            hint="A police report, an earlier lawyer, the court and case number. Sensitive."
          />
        </Wide>
        <TextControl
          f={f}
          name="people_affected"
          label="Number of people affected"
          optional
          inputMode="numeric"
          hint="A whole number, if more than the client are affected."
        />
        <Wide>
          <TextControl
            f={f}
            name="desired_outcome"
            label="What the client wants to happen"
            optional
            rows={3}
            max={L.desiredOutcomeMax}
          />
        </Wide>
      </Group>

      <Group legend="Urgency and safety">
        <Wide>
          <Check f={f} name="is_urgent" label="This case is urgent" />
        </Wide>
        {(values.is_urgent || values.urgency_reason.trim() !== '') && (
          <Wide>
            <TextControl
              f={f}
              name="urgency_reason"
              label="Why it is urgent"
              optional
              rows={2}
              max={L.urgencyReasonMax}
            />
          </Wide>
        )}
        <TextControl
          f={f}
          name="deadline_date"
          label="Deadline"
          type="date"
          optional
          hint="A court date or filing deadline, if there is one."
        />
        <Wide>
          <Check
            f={f}
            name="safety_concern"
            label="There is a safety concern"
            hint="The client, or someone else, may be at risk. These cases are treated first."
          />
        </Wide>
        {(values.safety_concern || values.safety_details.trim() !== '') && (
          <Wide>
            <TextControl
              f={f}
              name="safety_details"
              label="Safety details"
              optional
              rows={3}
              max={L.safetyDetailsMax}
              hint="Sensitive. Only what the people on the case need to keep the client safe."
            />
          </Wide>
        )}
      </Group>
    </div>
  )
}
