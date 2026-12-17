import { ApiError, isApiError } from '../../../http'

export const NAME_TAKEN = 'Another focus area already has this name. Names are compared ignoring upper and lower case.'

/**
 * `409 ALREADY_EXISTS` is about the name field, so it is turned into a field error (the same shape the
 * server uses for `400 VALIDATION_ERROR`), which `useAction` then puts on the field. Anything else is
 * returned as it is.
 */
export function nameConflictAsFieldError(error: unknown): unknown {
  if (isApiError(error) && error.code === 'ALREADY_EXISTS') {
    return new ApiError(NAME_TAKEN, 'VALIDATION_ERROR', 400, [{ field: 'name', message: NAME_TAKEN }])
  }
  return error
}
