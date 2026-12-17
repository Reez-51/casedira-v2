import type { ChangeEvent } from 'react'
import Button from '../../../component/Button'
import { FormError } from '../../../component/feedback/StateViews'
import { inputClass } from '../../../component/form/fieldStyle'
import { DOCUMENT_ACCEPT, DOCUMENT_LIMITS, checkDescription } from '../../../forms/document'
import { formatBytes } from '../../../http'
import type { UploadItem, UploadStatus } from '../../../services/documentUpload'
import { useDocumentUpload } from './useDocumentUpload'

/** What each state means to the person, in words (never colour alone). */
const STATUS_TEXT: Record<UploadStatus, string> = {
  ready: 'Ready to upload',
  waiting: 'Getting ready…',
  uploading: 'Uploading…',
  uploaded: 'Uploaded; not added to the case yet',
  done: 'Added to the case',
  failed: 'Not uploaded',
}

function FileRow({
  item,
  problem,
  busy,
  onDescription,
  onRemove,
  onRetry,
}: {
  item: UploadItem
  problem?: string
  busy: boolean
  onDescription: (text: string) => void
  onRemove: () => void
  onRetry: () => void
}) {
  const editable = item.status === 'ready' || item.status === 'failed'
  const descriptionError = checkDescription(item.description)
  const id = `doc-desc-${item.id}`

  return (
    <li className="rounded-[12px] border border-line bg-surface p-3">
      <div className="flex flex-wrap items-start gap-x-3 gap-y-1">
        <div className="min-w-0 flex-1">
          <p className="font-medium break-all">{item.file.name}</p>
          <p className="text-xs text-mute">{formatBytes(item.file.size)}</p>
        </div>
        <p className={`text-sm ${item.status === 'failed' ? 'font-semibold text-bad' : item.status === 'done' ? 'text-ok' : 'text-mute'}`}>
          {STATUS_TEXT[item.status]}
        </p>
      </div>

      {problem && (
        <p role="alert" className="mt-1 text-sm text-bad">
          {problem}
        </p>
      )}
      {item.error && (
        <p role="alert" className="mt-1 text-sm text-bad">
          {item.error}
        </p>
      )}

      {editable && (
        <div className="mt-2">
          <label htmlFor={id} className="mb-1 block text-xs text-mute">
            What it is (optional), like "the signed lease"
          </label>
          <input
            id={id}
            value={item.description}
            onChange={(e) => onDescription(e.target.value)}
            maxLength={DOCUMENT_LIMITS.descriptionMax}
            disabled={busy}
            aria-invalid={descriptionError ? true : undefined}
            className={inputClass(!!descriptionError)}
          />
          {descriptionError && <p className="mt-1 text-sm text-bad">{descriptionError}</p>}
        </div>
      )}

      {editable && (
        <div className="mt-2 flex flex-wrap gap-2">
          {item.status === 'failed' && (
            <Button size="sm" onClick={onRetry} disabled={busy || !!problem} aria-label={`Try again: ${item.file.name}`}>
              Try again
            </Button>
          )}
          <Button size="sm" onClick={onRemove} disabled={busy} aria-label={`Take off the list: ${item.file.name}`}>
            Take off the list
          </Button>
        </div>
      )}
    </li>
  )
}

/**
 * Add documents to a case: choose files, see each file's problems BEFORE anything is sent, then one
 * button runs the three steps (see services/documentUpload.ts). Each file shows where it is; one that
 * fails can be tried again on its own without uploading the finished ones again.
 */
export default function DocumentUploadForm({ caseId, onRegistered }: { caseId: string; onRegistered: (count: number) => void }) {
  const upload = useDocumentUpload({ caseId, onRegistered })

  function choose(event: ChangeEvent<HTMLInputElement>) {
    upload.addFiles(Array.from(event.target.files ?? []))
    // Empty the input, so choosing the same file again (after taking it off) still fires a change.
    event.target.value = ''
  }

  const descriptionsOk = upload.items.every((item) => !checkDescription(item.description))
  const canRun = !upload.busy && !upload.hasProblems && descriptionsOk && (upload.toSendCount > 0 || upload.waitingToRegister)
  const label = upload.busy
    ? 'Working…'
    : upload.toSendCount > 0
      ? `${upload.retrying ? 'Try again with' : 'Upload'} ${upload.toSendCount} file${upload.toSendCount === 1 ? '' : 's'}`
      : 'Add the uploaded files to the case'

  return (
    <section aria-labelledby="documents-add-heading" className="rounded-[16px] border border-line bg-surface p-5 phone:p-4">
      <h3 id="documents-add-heading" className="text-lg font-semibold">
        Add documents
      </h3>
      <p className="mt-1 mb-4 text-sm text-mute">
        Up to {DOCUMENT_LIMITS.maxFiles} files at a time. Documents (PDF, Word, Excel, text) and images up to 25 MB each; audio up to 50 MB.
        Everyone who can see this case will be able to open them.
      </p>

      <label htmlFor="documents-files" className="mb-1.5 block text-sm font-medium">
        Choose files
      </label>
      <input
        id="documents-files"
        type="file"
        multiple
        accept={DOCUMENT_ACCEPT}
        onChange={choose}
        disabled={upload.busy}
        className="block w-full min-w-0 rounded-[10px] border border-line bg-surface p-2 text-sm file:mr-3 file:rounded-[8px] file:border file:border-line file:bg-soft file:px-3 file:py-1.5 disabled:opacity-60"
      />

      {upload.generalProblems.map((message) => (
        <p key={message} role="alert" className="mt-2 text-sm text-bad">
          {message}
        </p>
      ))}

      {upload.items.length > 0 && (
        <ul aria-label="Files to add" className="mt-4 space-y-2.5">
          {upload.items.map((item) => (
            <FileRow
              key={item.id}
              item={item}
              problem={upload.problemByItem[item.id]}
              busy={upload.busy}
              onDescription={(text) => upload.setDescription(item.id, text)}
              onRemove={() => upload.removeItem(item.id)}
              onRetry={() => upload.run(item.id)}
            />
          ))}
        </ul>
      )}

      <div className="mt-4 space-y-3">
        <FormError>{upload.listProblem || upload.registerError}</FormError>
        <p role="status" className="text-sm text-mute">
          {upload.busy ? 'Uploading. Keep this page open until it finishes.' : ''}
        </p>
        <Button variant="primary" onClick={() => upload.run()} disabled={!canRun} className="phone:w-full">
          {label}
        </Button>
      </div>
    </section>
  )
}
