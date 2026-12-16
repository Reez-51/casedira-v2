import { ApiError } from './errors.ts'
import { isSafeUrl } from './files.ts'

/**
 * Step 2 of a download (step 1 is `getFileLink` in download.ts): let the browser open the link.
 * The storage service names the file as the uploader did, so this only has to navigate to it;
 * `noopener` keeps the opened page from reaching ours.
 *
 * Browser only (it clicks a temporary anchor), which is why it lives apart from download.ts: the
 * unit tests are type-checked without DOM types and import download.ts.
 */
export function openFileLink(url: string): void {
  if (!isSafeUrl(url)) throw new ApiError('That file link is not secure, so it was not opened.', 'INVALID_RESPONSE', 0)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.target = '_blank'
  anchor.rel = 'noopener noreferrer'
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
}
