import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import Button from '../../component/Button'
import { FormError } from '../../component/feedback/StateViews'
import { CONSENT_VERSION_FIELD } from '../../forms/publicConsent'
import { splitServerErrors } from '../../forms/publicFields'
import {
  SUBMISSION_FIELD_PATHS,
  buildSubmissionBody,
  emptySubmissionForm,
  validateSubmission,
  type SubmissionFileBody,
  type SubmissionForm,
} from '../../forms/publicSubmission'
import { todayIso } from '../../format'
import { useAction } from '../../hooks/useAction'
import { useResource } from '../../hooks/useResource'
import { createIdempotencyKeeper, declareFiles, isApiError } from '../../http'
import { PATHS } from '../../routes'
import { publicFocusAreasApi } from '../../services/publicFocusAreasApi'
import type { SubmissionReceipt } from '../../services/publicSubmissions'
import { publicSubmissionsApi } from '../../services/publicSubmissionsApi'
import { FormSection } from './Controls'
import FilePicker, { type PickedFile } from './FilePicker'
import { SUBMISSION_ACCEPT, SUBMISSION_FILE_HINT } from './fileLimits'
import Honeypot from './Honeypot'
import HumanCheck from './HumanCheck'
import ReceiptScreen from './ReceiptScreen'
import AboutYouSection from './submit/AboutYouSection'
import ConsentSection from './submit/ConsentSection'
import MatterSection from './submit/MatterSection'
import UrgencySection from './submit/UrgencySection'
import { useHumanCheck } from './useHumanCheck'
import { useUploadSession } from './useUploadSession'

/**
 * `/submit`: a member of the public sends a case to the firm. No login, often on a phone with a weak
 * connection, so the form is one plain column and a failed step can be repeated without starting over.
 *
 * What it does, from the API document:
 *   1. (only with files) `POST /public/submissions/uploads`: declare them, get one link each, then
 *      `PUT` each file to its link (the storage service, not the API).
 *   2. `POST /public/submissions`: the case, with the `submission_id` and each file's `path` unchanged.
 *      The answer carries the REFERENCE and the ACCESS CODE, once: the code cannot be shown again.
 * Each call needs a Turnstile token (single-use, so one per call) and carries an Idempotency-Key that
 * is kept until the case is accepted, so a double click or a retry after a lost answer submits ONE case.
 * Successful submissions are limited to 5 an hour per address (a `429` says how long to wait).
 */
export default function SubmitCasePage() {
  const [form, setForm] = useState<SubmissionForm>(emptySubmissionForm)
  const [picked, setPicked] = useState<PickedFile[]>([])
  const [attempted, setAttempted] = useState(false)
  const [focusTick, setFocusTick] = useState(0)
  const [receipt, setReceipt] = useState<SubmissionReceipt | null>(null)
  // "Today" is the browser's: decided once, when the page opens (not during render).
  const [today] = useState(() => todayIso())

  const nextFileId = useRef(0)
  const formRef = useRef<HTMLFormElement>(null)
  const bannerRef = useRef<HTMLDivElement>(null)

  const human = useHumanCheck()
  // One key per case until it is accepted: a retry reuses it, an edited form gets a fresh one.
  const [submitKeys] = useState(() => createIdempotencyKeeper())
  const uploads = useUploadSession({
    declare: async (files, captchaToken, key) => {
      const result = await publicSubmissionsApi.declareUploads(files, captchaToken, key)
      return { ownerId: result.submissionId, tickets: result.tickets }
    },
    send: (ticket, blob) => publicSubmissionsApi.sendFile(ticket, blob),
  })
  const areas = useResource('public-focus-areas', (signal) => publicFocusAreasApi.list(signal))

  const fileProblems = useMemo(
    () => (picked.length > 0 ? declareFiles('submission', picked.map((p) => p.file)).problems : []),
    [picked],
  )
  const clientErrors = useMemo(() => (attempted ? validateSubmission(form, today) : {}), [attempted, form, today])

  const send = useAction(async (values: SubmissionForm, chosen: PickedFile[]): Promise<SubmissionReceipt> => {
    const blobs = chosen.map((c) => c.file)
    let submissionId: string | undefined
    let files: SubmissionFileBody[] = []

    if (blobs.length > 0) {
      const { declared } = declareFiles('submission', blobs)
      const session = await uploads.run(declared, blobs, human)
      submissionId = session.ownerId
      // The links come back in the order the files were declared.
      files = session.tickets.map((ticket, index) => ({
        path: ticket.path,
        kind: ticket.kind,
        original_name: declared[index].name,
        mime_type: ticket.mime_type,
        size_bytes: ticket.size_bytes,
      }))
    }

    const body = buildSubmissionBody(values, { submissionId, files })
    const captcha = await human.take()
    try {
      const result = await publicSubmissionsApi.submit(body, captcha, submitKeys.current(JSON.stringify(body)))
      submitKeys.done()
      uploads.finish()
      return result
    } catch (error) {
      if (isApiError(error) && error.kind === 'idempotency_key_reused') {
        // The key was used for a request that differs from this one: it can never match, so start a new one.
        submitKeys.done()
        throw new Error('That could not be sent. Press the button again.', { cause: error })
      }
      throw error
    }
  })

  const { placed, other } = splitServerErrors(send.fieldErrors, SUBMISSION_FIELD_PATHS)
  const errors = { ...clientErrors, ...placed }
  const notices = [
    ...(send.fieldErrors[CONSENT_VERSION_FIELD]
      ? ['The privacy notice has changed since this page was loaded. Reload the page, read the new notice and send again.']
      : []),
    ...(send.error ? [send.error] : []),
    ...other,
  ]
  const noticeText = notices.join(' ')
  const pending = send.pending
  const sentFiles = uploads.progress.filter((p) => p.state === 'done').length

  // After a failed check, move to the first question that needs attention.
  useEffect(() => {
    if (focusTick > 0) formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus()
  }, [focusTick])
  // After the server refuses a field, the same.
  useEffect(() => {
    if (Object.keys(send.fieldErrors).length > 0) {
      formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus()
    }
  }, [send.fieldErrors])
  // After any other failure, move to the message so a screen reader reads it.
  useEffect(() => {
    if (noticeText) bannerRef.current?.focus()
  }, [noticeText])

  function change(patch: Partial<SubmissionForm>) {
    setForm((previous) => ({ ...previous, ...patch }))
    if (send.error || Object.keys(send.fieldErrors).length > 0) send.reset()
  }

  function addFiles(chosen: File[]) {
    if (chosen.length === 0) return
    setPicked((previous) => [...previous, ...chosen.map((file) => ({ id: `file-${nextFileId.current++}`, file }))])
    uploads.reset()
    send.reset()
  }

  function removeFile(id: string) {
    setPicked((previous) => previous.filter((p) => p.id !== id))
    uploads.reset()
    send.reset()
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setAttempted(true)
    if (Object.keys(validateSubmission(form, today)).length > 0 || fileProblems.length > 0) {
      setFocusTick((tick) => tick + 1)
      return
    }
    const result = await send.run(form, picked)
    if (result) {
      // The answers are no longer needed here: do not keep a stranger's story in memory.
      setReceipt(result)
      setForm(emptySubmissionForm())
      setPicked([])
      setAttempted(false)
    }
  }

  function startAnother() {
    setReceipt(null)
  }

  if (receipt) {
    return (
      <ReceiptScreen
        title="We have received your case"
        intro="Thank you for telling us what happened."
        reference={receipt.reference}
        accessCode={receipt.accessCode}
        notice={receipt.notice}
        checkPath={PATHS.submitStatus}
        checkLabel="Check on your case"
        anotherLabel="Send another case"
        onAnother={startAnother}
      />
    )
  }

  const errorCount = Object.keys(errors).length + (fileProblems.length > 0 ? 1 : 0)

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-[28px] phone:text-[24px]">Submit a case</h1>
        <p className="mt-2 text-mute">
          Tell us what happened and how to reach you. You do not need an account. Questions marked
          (optional) can be skipped.
        </p>
        <p className="mt-2 text-sm text-mute">
          This form is not an emergency service. If someone is in danger right now, contact your local
          emergency services first. Already sent a case?{' '}
          <Link to={PATHS.submitStatus} className="font-medium text-brand hover:underline">
            Check on it
          </Link>
          .
        </p>
      </div>

      <form ref={formRef} onSubmit={handleSubmit} noValidate className="relative space-y-6">
        <AboutYouSection form={form} set={change} errors={errors} disabled={pending} />
        <MatterSection
          form={form}
          set={change}
          errors={errors}
          disabled={pending}
          areas={areas.data ?? []}
          areasProblem={areas.error}
          onReloadAreas={areas.reload}
          today={today}
        />
        <UrgencySection form={form} set={change} errors={errors} disabled={pending} today={today} />

        <FormSection title="Files" description="Documents, photos or voice recordings that help explain your case. This is optional.">
          <FilePicker
            id="submit-files"
            label="Add files"
            hint={SUBMISSION_FILE_HINT}
            accept={SUBMISSION_ACCEPT}
            files={picked}
            problems={fileProblems}
            progress={uploads.progress}
            disabled={pending}
            onAdd={addFiles}
            onRemove={removeFile}
          />
        </FormSection>

        <ConsentSection form={form} set={change} errors={errors} disabled={pending} />

        <Honeypot value={form.website} onChange={(website) => change({ website })} />
        <HumanCheck check={human} />

        {attempted && errorCount > 0 && !noticeText && (
          <div role="alert" className="rounded-[14px] border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-800">
            Some answers need fixing. They are marked above.
          </div>
        )}
        {noticeText && (
          <div ref={bannerRef} tabIndex={-1} className="outline-none">
            <FormError>{noticeText}</FormError>
          </div>
        )}
        {pending && (
          <p role="status" className="text-sm text-mute">
            {picked.length > 0 && sentFiles < picked.length
              ? `Sending your files (${sentFiles} of ${picked.length} sent)…`
              : 'Sending your case…'}{' '}
            Please keep this page open.
          </p>
        )}

        <Button
          type="submit"
          variant="primary"
          disabled={pending || human.state === 'checking'}
          className="w-full text-base"
        >
          {pending ? 'Sending…' : human.state === 'checking' ? 'Waiting for the security check…' : 'Send my case'}
        </Button>
      </form>
    </div>
  )
}
