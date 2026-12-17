import { useState, type FormEvent } from 'react'
import Button from '../../component/Button'
import { FormError } from '../../component/feedback/StateViews'
import {
  ACCESS_CODE_MAX_INPUT,
  LOOKUP_EXAMPLE,
  validateLookup,
  type LookupForm as LookupValues,
  type LookupKind,
} from '../../forms/publicLookup'
import { TextField } from './Controls'

/**
 * Reference + access code: the question both status pages ask. It checks the two answers have a
 * possible shape (a wrong-but-well-formed pair is the server's `404`, which never says which of the
 * two was wrong) and hands them to `onSubmit`. The values live in this component only: never in the
 * address, in storage or in the console.
 */
export default function LookupForm({
  kind,
  pending,
  error,
  submitLabel,
  onSubmit,
  onEdit,
}: {
  kind: LookupKind
  pending: boolean
  /** The sentence for a failed check. */
  error: string
  submitLabel: string
  onSubmit: (values: LookupValues) => void
  /** The person changed an answer: forget the old failure. */
  onEdit: () => void
}) {
  const [values, setValues] = useState<LookupValues>({ reference: '', accessCode: '' })
  const [attempted, setAttempted] = useState(false)
  const errors = attempted ? validateLookup(values, kind) : {}
  const example = LOOKUP_EXAMPLE[kind]

  function change(patch: Partial<LookupValues>) {
    setValues((previous) => ({ ...previous, ...patch }))
    if (error) onEdit()
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setAttempted(true)
    if (Object.keys(validateLookup(values, kind)).length > 0) return
    onSubmit(values)
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-4">
      <TextField
        id="lookup-reference"
        label="Reference"
        hint={`For example ${example.reference}. Capital letters do not matter.`}
        value={values.reference}
        onChange={(reference) => change({ reference })}
        error={errors.reference}
        autoComplete="off"
        lowercase
        maxLength={40}
        disabled={pending}
      />
      <TextField
        id="lookup-access-code"
        label="Access code"
        hint={`For example ${example.accessCode}. Dashes and spaces do not matter.`}
        value={values.accessCode}
        onChange={(accessCode) => change({ accessCode })}
        error={errors.access_code}
        autoComplete="off"
        lowercase
        maxLength={ACCESS_CODE_MAX_INPUT}
        disabled={pending}
      />
      <FormError>{error}</FormError>
      <Button type="submit" variant="primary" disabled={pending} className="w-full text-base">
        {pending ? 'Checking…' : submitLabel}
      </Button>
    </form>
  )
}
