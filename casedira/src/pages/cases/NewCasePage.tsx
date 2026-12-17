import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import Button from '../../component/Button'
import { FormError } from '../../component/feedback/StateViews'
import PageHeader from '../../component/PageHeader'
import { todayIso } from '../../format'
import {
  CASE_FORM_KEYS,
  emptyCaseForm,
  validateNewCase,
  type CaseCreateBody,
  type CaseFormValues,
  type FieldErrors,
} from '../../forms/case'
import { createIdempotencyKeeper, isApiError } from '../../http'
import { useAction } from '../../hooks/useAction'
import { PATHS, caseUrl } from '../../routes'
import { casesApi } from '../../services/casesApi'
import { useApp } from '../../state/AppContext'
import CaseFormFields from './form/CaseFormFields'
import { useServerErrors } from './form/useServerErrors'
import { NEW_CASE_STATE } from './caseNavState'

/**
 * `/cases/new`: open a case directly, for a walk-in client (`POST /cases`). The route needs
 * `create_cases` and `view_all_cases`; the server checks the same. A case made from a submission is
 * opened from the submission instead (`POST /submissions/{id}/convert`), which carries its details over.
 *
 * Nothing is typed into browser storage: a half-written case lives only in this page.
 */
export default function NewCasePage() {
  const { focusAreas, refreshCases } = useApp()
  const navigate = useNavigate()

  const [values, setValues] = useState<CaseFormValues>(emptyCaseForm)
  const [errors, setErrors] = useState<FieldErrors>({})
  // "Today" for the incident-date limit: decided by this browser, once, not on every render.
  const [today] = useState(() => todayIso())
  // One key per case until it is opened (see createIdempotencyKeeper): a double click or a retry after a
  // lost answer opens ONE case. Editing the form before retrying makes a new key (the fingerprint).
  const [keys] = useState(() => createIdempotencyKeeper())
  const formRef = useRef<HTMLFormElement>(null)

  const create = useAction(async (body: CaseCreateBody) => {
    try {
      return await casesApi.create(body, keys.current(JSON.stringify(body)))
    } catch (error) {
      // The key was used for a different request: it can never succeed, so the next try gets a new one.
      if (isApiError(error) && error.kind === 'idempotency_key_reused') keys.done()
      throw error
    }
  })

  // What the server said about fields, on the form's fields; what it said about others, in the banner.
  const server = useServerErrors(create.fieldErrors, CASE_FORM_KEYS)
  const shownErrors: FieldErrors = { ...server.fields, ...errors }

  // After a failed check (ours, or the server's), move to the first field that needs attention. Keyed on
  // the attempt, not on `errors`, so fixing a field does not pull the cursor away from what is being typed.
  const [failedChecks, setFailedChecks] = useState(0)
  useEffect(() => {
    formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus()
  }, [failedChecks, create.fieldErrors])

  function change<K extends keyof CaseFormValues>(key: K, value: CaseFormValues[K]) {
    setValues((prev) => ({ ...prev, [key]: value }))
    // The person is fixing this field: its old complaint no longer applies.
    server.dismiss(key)
    setErrors((prev) => {
      if (!(key in prev)) return prev
      const rest = { ...prev }
      delete rest[key]
      return rest
    })
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const checked = validateNewCase(values, { today })
    if (!checked.body) {
      setErrors(checked.errors)
      setFailedChecks((n) => n + 1)
      create.reset()
      return
    }
    setErrors({})

    const opened = await create.run(checked.body)
    if (!opened) return // the reason is in create.error / create.fieldErrors

    keys.done() // the next case is a new thing
    void refreshCases() // the dashboard's counts and list now include it
    navigate(caseUrl(opened.id), { state: NEW_CASE_STATE })
  }

  const choices = focusAreas.map((area) => ({ id: area.id, name: area.name }))

  return (
    <div className="mx-auto max-w-[860px]">
      <PageHeader
        title="New case"
        description="Open a case for a client who came to you directly. For a message sent through the public form, open it under Submissions and convert it: that keeps the client's own words."
      />

      {choices.length === 0 && (
        <p role="status" className="mb-4 rounded-[14px] border border-warn/40 bg-warn-soft px-4 py-3 text-sm">
          There are no focus areas to choose from yet, and a case needs one. A supervisor can add one on the{' '}
          <Link to={PATHS.focusAreas} className="font-semibold underline">
            Focus areas
          </Link>{' '}
          page.
        </p>
      )}

      <form
        ref={formRef}
        onSubmit={handleSubmit}
        noValidate
        autoComplete="off"
        aria-busy={create.pending}
        className="space-y-5"
      >
        <p className="text-sm text-mute">
          Fields marked (optional) can be left empty; everything else is needed. A case starts open, with nobody
          assigned: you choose who works on it once it is opened.
        </p>

        <CaseFormFields
          idPrefix="new-case"
          values={values}
          errors={shownErrors}
          disabled={create.pending}
          focusAreas={choices}
          today={today}
          onChange={change}
        />

        {server.unplaced.length > 0 && (
          <FormError>
            {server.unplaced.map(([field, message]) => (
              <p key={field}>{message}</p>
            ))}
          </FormError>
        )}
        <FormError>{create.error}</FormError>

        <div className="flex flex-wrap gap-2">
          <Button type="submit" variant="primary" disabled={create.pending}>
            {create.pending ? 'Opening the case…' : 'Open the case'}
          </Button>
          <Link
            to={PATHS.cases}
            className="rounded-[10px] border border-line bg-surface px-3.5 py-2 hover:border-brand"
          >
            Cancel
          </Link>
        </div>
      </form>
    </div>
  )
}
