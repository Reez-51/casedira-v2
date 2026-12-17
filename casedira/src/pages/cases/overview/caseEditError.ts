import { ApiError, isApiError } from '../../../http'

/**
 * `PATCH /cases/{id}` answers 404 for a case you may see but may not edit ("hidden from you or not yours
 * to edit"), so the plain "we couldn't find that" would send the person looking for a case that is right
 * there. Everything else keeps the client's own sentence.
 */
export function explainEditFailure(error: unknown): unknown {
  if (isApiError(error) && error.kind === 'not_found') {
    return new ApiError(
      "You can't change this case. It may not be assigned to you, or it may have been removed.",
      error.code,
      error.status,
      error.details,
    )
  }
  return error
}
