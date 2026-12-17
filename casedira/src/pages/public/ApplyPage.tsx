import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import Button from '../../component/Button'
import { FormError } from '../../component/feedback/StateViews'
import { CONSENT_VERSION_FIELD } from '../../forms/publicConsent'
import {
  APPLICATION_FIELD_PATHS,
  FILE_KIND_OPTIONS,
  buildApplicationBody,
  emptyApplicationForm,
  validateApplication,
  type ApplicationFileBody,
  type ApplicationForm,
  type RefereeForm,
} from '../../forms/publicApplication'
import { splitServerErrors } from '../../forms/publicFields'
import { todayIso } from '../../format'
import { useAction } from '../../hooks/useAction'
import { useResource } from '../../hooks/useResource'
import { createIdempotencyKeeper, declareFiles, isApiError, type FileProblem } from '../../http'
import { PATHS } from '../../routes'
import type { ApplicationReceipt } from '../../services/publicApplications'
import { publicApplicationsApi } from '../../services/publicApplicationsApi'
import { publicFocusAreasApi } from '../../services/publicFocusAreasApi'
import ApplicantSection from './apply/ApplicantSection'
import BackgroundSection from './apply/BackgroundSection'
import DeclarationsSection from './apply/DeclarationsSection'
import FocusAreasSection from './apply/FocusAreasSection'
import RefereesSection from './apply/RefereesSection'
import { FormSection } from './Controls'
import FilePicker, { type PickedFile } from './FilePicker'
import { APPLICATION_ACCEPT, APPLICATION_FILE_HINT } from './fileLimits'
import Honeypot from './Honeypot'
import HumanCheck from './HumanCheck'
import ReceiptScreen from './ReceiptScreen'
import { useHumanCheck } from './useHumanCheck'
import { useUploadSession } from './useUploadSession'

const NO_CV: FileProblem[] = [{ index: -1, name: '', reason: 'Add your CV. It is required.' }]

/** The kinds of the picked files, in order, as `declareFiles` wants them. */
const kindsOf = (files: readonly PickedFile[]) =>
  files.map((f): 'cv' | 'certificate' | 'other' => (f.kind === 'cv' || f.kind === 'certificate' ? f.kind : 'other'))

/**
 * `/apply`: a member of the public applies to become a paralegal. No login. Same shape as `/submit`:
 *   1. `POST /public/applications/uploads`: declare the files (a CV is required: exactly one `cv`), then
 *      `PUT` each to its link.
 *   2. `POST /public/applications`: the application, with the `application_id` and each file's `path`
 *      unchanged. The answer carries the REFERENCE and the ACCESS CODE, once: the code cannot be shown
 *      again, and it is how the applicant checks on, or withdraws, the application.
 * Only one application per email can be in progress (`409` otherwise); a person can apply again once
 * the earlier one is decided or withdrawn. Successful applications are limited to 5 an hour per address.
 */
export default function ApplyPage() {
  const [form, setForm] = useState<ApplicationForm>(emptyApplicationForm)
  const [picked, setPicked] = useState<PickedFile[]>([])
  const [attempted, setAttempted] = useState(false)
  const [focusTick, setFocusTick] = useState(0)
  const [receipt, setReceipt] = useState<ApplicationReceipt | null>(null)
  const [today] = useState(() => todayIso())

  const nextFileId = useRef(0)
  const formRef = useRef<HTMLFormElement>(null)
  const bannerRef = useRef<HTMLDivElement>(null)

  const human = useHumanCheck()
  const [submitKeys] = useState(() => createIdempotencyKeeper())
  const uploads = useUploadSession({
    declare: async (files, captchaToken, key) => {
      const result = await publicApplicationsApi.declareUploads(files, captchaToken, key)
      return { ownerId: result.applicationId, tickets: result.tickets }
    },
    send: (ticket, blob) => publicApplicationsApi.sendFile(ticket, blob),
  })
  const areas = useResource('public-focus-areas', (signal) => publicFocusAreasApi.list(signal))

  const fileProblems = useMemo<readonly FileProblem[]>(() => {
    if (picked.length === 0) return attempted ? NO_CV : []
    return declareFiles('application', picked.map((p) => p.file), { applicationKinds: kindsOf(picked) }).problems
  }, [picked, attempted])
  const clientErrors = useMemo(() => (attempted ? validateApplication(form, today) : {}), [attempted, form, today])

  const send = useAction(async (values: ApplicationForm, chosen: PickedFile[]): Promise<ApplicationReceipt> => {
    const blobs = chosen.map((c) => c.file)
    const { declared } = declareFiles('application', blobs, { applicationKinds: kindsOf(chosen) })
    const session = await uploads.run(declared, blobs, human)
    // The links come back in the order the files were declared.
    const files: ApplicationFileBody[] = session.tickets.map((ticket, index) => ({
      path: ticket.path,
      kind: ticket.kind,
      original_name: declared[index].name,
      mime_type: ticket.mime_type,
      size_bytes: ticket.size_bytes,
    }))

    const body = buildApplicationBody(values, { applicationId: session.ownerId, files })
    const captcha = await human.take()
    try {
      const result = await publicApplicationsApi.submit(body, captcha, submitKeys.current(JSON.stringify(body)))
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

  const { placed, other } = splitServerErrors(send.fieldErrors, APPLICATION_FIELD_PATHS)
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

  function change(patch: Partial<ApplicationForm>) {
    setForm((previous) => ({ ...previous, ...patch }))
    if (send.error || Object.keys(send.fieldErrors).length > 0) send.reset()
  }

  function changeReferee(index: 0 | 1, patch: Partial<RefereeForm>) {
    setForm((previous) => {
      const referees: [RefereeForm, RefereeForm] = [previous.referees[0], previous.referees[1]]
      referees[index] = { ...referees[index], ...patch }
      return { ...previous, referees }
    })
    if (send.error || Object.keys(send.fieldErrors).length > 0) send.reset()
  }

  function addFiles(chosen: File[]) {
    if (chosen.length === 0) return
    setPicked((previous) => {
      // The first file is offered as the CV; the person can change it.
      let hasCv = previous.some((p) => p.kind === 'cv')
      const added = chosen.map((file) => {
        const kind = hasCv ? 'other' : 'cv'
        hasCv = true
        return { id: `file-${nextFileId.current++}`, file, kind }
      })
      return [...previous, ...added]
    })
    uploads.reset()
    send.reset()
  }

  function removeFile(id: string) {
    setPicked((previous) => previous.filter((p) => p.id !== id))
    uploads.reset()
    send.reset()
  }

  function setKind(id: string, kind: string) {
    setPicked((previous) => previous.map((p) => (p.id === id ? { ...p, kind } : p)))
    uploads.reset()
    send.reset()
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setAttempted(true)
    const filesOk =
      picked.length > 0 &&
      declareFiles('application', picked.map((p) => p.file), { applicationKinds: kindsOf(picked) }).problems.length === 0
    if (Object.keys(validateApplication(form, today)).length > 0 || !filesOk) {
      setFocusTick((tick) => tick + 1)
      return
    }
    const result = await send.run(form, picked)
    if (result) {
      // The answers are no longer needed here: do not keep a stranger's details in memory.
      setReceipt(result)
      setForm(emptyApplicationForm())
      setPicked([])
      setAttempted(false)
    }
  }

  if (receipt) {
    return (
      <ReceiptScreen
        title="We have received your application"
        intro="Thank you for applying."
        reference={receipt.reference}
        accessCode={receipt.accessCode}
        notice={receipt.notice}
        checkPath={PATHS.applyStatus}
        checkLabel="Check on, or withdraw, your application"
        anotherLabel="Start another application"
        onAnother={() => setReceipt(null)}
      />
    )
  }

  const errorCount = Object.keys(errors).length + (fileProblems.length > 0 ? 1 : 0)

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-[28px] phone:text-[24px]">Apply to become a paralegal</h1>
        <p className="mt-2 text-mute">
          Tell us about yourself and attach your CV. You do not need an account. Questions marked
          (optional) can be skipped. Only one application per email address can be in progress at a time.
        </p>
        <p className="mt-2 text-sm text-mute">
          Already applied?{' '}
          <Link to={PATHS.applyStatus} className="font-medium text-brand hover:underline">
            Check on your application
          </Link>
          .
        </p>
      </div>

      <form ref={formRef} onSubmit={handleSubmit} noValidate className="relative space-y-6">
        <ApplicantSection form={form} set={change} errors={errors} disabled={pending} />
        <BackgroundSection form={form} set={change} errors={errors} disabled={pending} today={today} />
        <FocusAreasSection
          areas={areas.data}
          loading={areas.loading}
          problem={areas.error}
          onReload={areas.reload}
          chosen={form.focusAreaIds}
          onChange={(focusAreaIds) => change({ focusAreaIds })}
          error={errors.focus_area_ids}
          disabled={pending}
        />
        <RefereesSection referees={form.referees} onChange={changeReferee} errors={errors} disabled={pending} />

        <FormSection title="Your CV and other files" description="Your CV is required. Certificates and other files are optional.">
          <FilePicker
            id="apply-files"
            label="Add files"
            hint={APPLICATION_FILE_HINT}
            accept={APPLICATION_ACCEPT}
            files={picked}
            problems={fileProblems}
            progress={uploads.progress}
            kinds={FILE_KIND_OPTIONS}
            disabled={pending}
            onAdd={addFiles}
            onRemove={removeFile}
            onKind={setKind}
          />
        </FormSection>

        <DeclarationsSection form={form} set={change} errors={errors} disabled={pending} />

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
              : 'Sending your application…'}{' '}
            Please keep this page open.
          </p>
        )}

        <Button
          type="submit"
          variant="primary"
          disabled={pending || human.state === 'checking'}
          className="w-full text-base"
        >
          {pending ? 'Sending…' : human.state === 'checking' ? 'Waiting for the security check…' : 'Send my application'}
        </Button>
      </form>
    </div>
  )
}
