import { Field } from '../../../component/form/Field'
import { describedBy, inputClass } from '../../../component/form/fieldStyle'
import { FOCUS_AREA_LIMITS } from '../../../forms/focusArea'

/** The two fields of a focus area: its name and the short public description. */
export default function FocusAreaFields({
  idPrefix,
  name,
  description,
  onName,
  onDescription,
  errors,
  disabled,
}: {
  idPrefix: string
  name: string
  description: string
  onName: (value: string) => void
  onDescription: (value: string) => void
  errors: Readonly<Record<string, string | undefined>>
  disabled: boolean
}) {
  const nameId = `${idPrefix}-name`
  const descriptionId = `${idPrefix}-description`
  return (
    <div className="space-y-4">
      <Field
        id={nameId}
        label="Name"
        hint={`${FOCUS_AREA_LIMITS.nameMin} to ${FOCUS_AREA_LIMITS.nameMax} characters, such as “Land” or “Family”. No two areas can share a name, whatever the letter case.`}
        error={errors.name}
      >
        <input
          id={nameId}
          value={name}
          maxLength={FOCUS_AREA_LIMITS.nameMax}
          autoComplete="off"
          disabled={disabled}
          onChange={(event) => onName(event.target.value)}
          className={inputClass(!!errors.name)}
          {...describedBy(nameId, true, errors.name)}
        />
      </Field>
      <Field
        id={descriptionId}
        label="Description"
        optional
        hint="Shown to the public on the case-submission form, so keep it short and never put internal notes in it."
        error={errors.description}
      >
        <textarea
          id={descriptionId}
          value={description}
          rows={3}
          maxLength={FOCUS_AREA_LIMITS.descriptionMax}
          disabled={disabled}
          onChange={(event) => onDescription(event.target.value)}
          className={inputClass(!!errors.description)}
          {...describedBy(descriptionId, true, errors.description)}
        />
      </Field>
    </div>
  )
}
