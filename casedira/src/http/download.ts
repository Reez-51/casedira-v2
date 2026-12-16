import type { HttpClient } from './client.ts'
import { ApiError, describeFailure } from './errors.ts'
import { isSafeUrl } from './files.ts'

/** What the three `.../link` endpoints answer with, besides the file or document record they name. */
export interface FileLink {
  url: string
  expires_in_seconds: number
}

/**
 * Step 1 of a download: ask the API for a link to a private file. `path` is one of
 * `/submissions/{id}/files/{fileId}/link`, `/applications/{id}/files/{fileId}/link`,
 * `/cases/{id}/documents/{docId}/link`. The link works for about 5 minutes and is signed for that
 * one file: ask again when it expires, and never keep it.
 */
export async function getFileLink<T extends FileLink = FileLink>(http: HttpClient, path: string, signal?: AbortSignal): Promise<T> {
  const link = await http.get<T>(path, { signal })
  if (!link || typeof link.url !== 'string' || !isSafeUrl(link.url)) {
    throw new ApiError(describeFailure({ status: 200, code: 'INVALID_RESPONSE' }), 'INVALID_RESPONSE', 200)
  }
  return link
}

// Step 2, opening the link in the browser, is `openFileLink` in openFileLink.ts (it needs the DOM,
// and this file is imported by the unit tests, which are type-checked without DOM types).
