import { Check, Loader2, Paperclip, TriangleAlert, X } from 'lucide-react'
import Button from '../../component/Button'
import { formatBytes, type FileProblem } from '../../http'
import { FILE_INPUT_CLASS } from './controlStyle'
import type { FileProgress } from './useUploadSession'

/** A file the person chose, kept as the browser's `File` (never read into memory by the page). */
export interface PickedFile {
  id: string
  file: File
  /** Applications only: what the file is (`cv`, `certificate`, `other`). */
  kind?: string
}

const STATE_TEXT: Record<FileProgress['state'], string> = {
  waiting: 'Waiting to be sent',
  uploading: 'Sending…',
  done: 'Sent',
  failed: 'Not sent',
}

/**
 * Choose files, see them listed with their size, and (while sending) the state of each one. Problems
 * with a file are shown on that file, in words, before anything is sent. `kinds` adds a "what is this
 * file" choice per file (the application form needs exactly one CV).
 */
export default function FilePicker({
  id: inputId,
  label,
  hint,
  accept,
  files,
  problems,
  progress,
  kinds,
  disabled = false,
  onAdd,
  onRemove,
  onKind,
}: {
  id: string
  label: string
  hint: string
  accept: string
  files: PickedFile[]
  /** From `declareFiles`: `index` is the position in `files` (-1 = about the whole list). */
  problems: readonly FileProblem[]
  /** State of each file while sending, by position. Empty before the first attempt. */
  progress: readonly FileProgress[]
  kinds?: readonly { value: string; label: string }[]
  disabled?: boolean
  onAdd: (files: File[]) => void
  onRemove: (id: string) => void
  onKind?: (id: string, kind: string) => void
}) {
  const general = problems.filter((problem) => problem.index < 0)

  return (
    <div>
      <label htmlFor={inputId} className="mb-1.5 block text-sm font-medium">
        {label}
      </label>
      <input
        id={inputId}
        type="file"
        multiple
        accept={accept}
        disabled={disabled}
        className={FILE_INPUT_CLASS}
        aria-describedby={`${inputId}-hint`}
        aria-invalid={problems.length > 0 ? true : undefined}
        onChange={(event) => {
          onAdd(Array.from(event.target.files ?? []))
          // Choosing the same file again must still count as a change.
          event.target.value = ''
        }}
      />
      <p id={`${inputId}-hint`} className="mt-1 text-xs text-mute">
        {hint}
      </p>

      {general.length > 0 && (
        <ul role="alert" className="mt-2 space-y-1 text-sm text-bad">
          {general.map((problem) => (
            <li key={problem.reason}>{problem.reason}</li>
          ))}
        </ul>
      )}

      {files.length > 0 && (
        <ul className="mt-3 space-y-2">
          {files.map((picked, index) => {
            const problem = problems.find((p) => p.index === index)
            const state = progress[index]
            return (
              <li key={picked.id} className="rounded-[10px] border border-line p-3">
                <div className="flex items-start gap-2">
                  <Paperclip size={16} aria-hidden="true" className="mt-1 shrink-0 text-mute" />
                  <div className="min-w-0 flex-1">
                    <p className="font-medium break-words">{picked.file.name}</p>
                    <p className="text-xs text-mute">{formatBytes(picked.file.size)}</p>
                  </div>
                  <Button
                    disabled={disabled}
                    onClick={() => onRemove(picked.id)}
                    aria-label={`Remove ${picked.file.name}`}
                    className="shrink-0"
                  >
                    <X size={14} aria-hidden="true" className="inline" /> Remove
                  </Button>
                </div>

                {kinds && onKind && (
                  <div className="mt-2">
                    <label htmlFor={`${inputId}-kind-${picked.id}`} className="sr-only">
                      What is {picked.file.name}?
                    </label>
                    <select
                      id={`${inputId}-kind-${picked.id}`}
                      value={picked.kind ?? 'other'}
                      disabled={disabled}
                      onChange={(event) => onKind(picked.id, event.target.value)}
                      className="w-full rounded-[10px] border border-line bg-surface px-3 py-2 text-base"
                    >
                      {kinds.map((kind) => (
                        <option key={kind.value} value={kind.value}>
                          {kind.label}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {problem && (
                  <p role="alert" className="mt-2 flex items-start gap-1.5 text-sm text-bad">
                    <TriangleAlert size={14} aria-hidden="true" className="mt-0.5 shrink-0" />
                    {problem.reason}
                  </p>
                )}
                {state && !problem && (
                  <p
                    role={state.state === 'failed' ? 'alert' : undefined}
                    className={`mt-2 flex items-start gap-1.5 text-sm ${
                      state.state === 'failed' ? 'text-bad' : state.state === 'done' ? 'text-ok' : 'text-mute'
                    }`}
                  >
                    {state.state === 'done' && <Check size={14} aria-hidden="true" className="mt-0.5 shrink-0" />}
                    {state.state === 'uploading' && (
                      <Loader2 size={14} aria-hidden="true" className="mt-0.5 shrink-0 animate-spin" />
                    )}
                    {state.state === 'failed' && <TriangleAlert size={14} aria-hidden="true" className="mt-0.5 shrink-0" />}
                    <span>
                      {STATE_TEXT[state.state]}
                      {state.state === 'failed' && state.message ? `: ${state.message}` : ''}
                    </span>
                  </p>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
