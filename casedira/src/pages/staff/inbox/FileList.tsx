import { useState } from 'react'
import Button from '../../../component/Button'
import { FormError } from '../../../component/feedback/StateViews'
import { formatDate } from '../../../format'
import { useAction } from '../../../hooks/useAction'
import { formatBytes, openFileLink } from '../../../http'
import { FILE_KIND_LABELS, formatDuration, labelOf } from './display'

/** What a download row needs of a file, whichever record it came from. */
export interface DownloadableFile {
  id: string
  name: string
  kind: string
  mime: string
  size: number
  /** Voice notes only. */
  seconds?: number | null
  addedAt: string
}

type GetLink = (fileId: string) => Promise<{ url: string }>

function FileRow({ file, getLink }: { file: DownloadableFile; getLink: GetLink }) {
  const [opened, setOpened] = useState(false)

  // A link lasts 5 minutes and is signed for this one file: ask for a fresh one on every click, open it
  // at once, and keep nothing. (`openFileLink` refuses anything that is not a secure link.)
  const download = useAction(async () => {
    const link = await getLink(file.id)
    openFileLink(link.url)
    return true as const
  })

  async function onDownload() {
    setOpened(false)
    if (await download.run()) setOpened(true)
  }

  const meta = [
    labelOf(FILE_KIND_LABELS, file.kind),
    file.mime,
    file.size > 0 ? formatBytes(file.size) : '',
    formatDuration(file.seconds),
    `added ${formatDate(file.addedAt)}`,
  ]
    .filter(Boolean)
    .join(' · ')

  return (
    <li className="py-3 first:pt-0 last:pb-0">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <div className="min-w-0 flex-1 basis-56">
          <p className="font-medium break-words">{file.name || 'Unnamed file'}</p>
          <p className="mt-0.5 text-xs break-words text-mute">{meta}</p>
        </div>
        <Button size="sm" onClick={onDownload} disabled={download.pending} aria-label={`Download ${file.name || 'file'}`} className="min-h-9 phone:w-full">
          {download.pending ? 'Preparing…' : 'Download'}
        </Button>
      </div>
      {download.error && (
        <div className="mt-2">
          <FormError>{download.error} Press Download to try again: a new link is made each time.</FormError>
        </div>
      )}
      {opened && !download.error && (
        <p role="status" className="mt-1.5 text-xs text-mute">
          The file was opened in a new tab. If nothing happened, allow pop-ups for this site and press Download again.
        </p>
      )}
    </li>
  )
}

/**
 * The files of a submission or an application, each with a Download button. The files are private: every
 * click asks the server for a link that works for 5 minutes, so an old tab never holds a live link.
 */
export default function FileList({ files, getLink, emptyText }: { files: readonly DownloadableFile[]; getLink: GetLink; emptyText: string }) {
  if (files.length === 0) return <p className="text-sm text-mute">{emptyText}</p>
  return (
    <>
      <ul className="divide-y divide-line">
        {files.map((file) => (
          <FileRow key={file.id} file={file} getLink={getLink} />
        ))}
      </ul>
      <p className="mt-3 text-xs text-mute">
        Each download link works for 5 minutes and is made when you press the button. If one has expired, press Download again.
      </p>
    </>
  )
}
