import { useCallback } from 'react'
import { defineParams, param, useUrlParams } from '../url'

/** `?case=NM-101`. The pattern keeps junk (`?case=<script>`) from ever reaching the app as an id. */
export const drawerParams = defineParams('drawer', {
  case: param.string(null, { pattern: /^[\w-]{1,64}$/ }),
})

/** The open case lives in the URL so it can be linked to and survives a refresh. */
export function useCaseDrawer() {
  const [{ case: caseId }, setParams] = useUrlParams(drawerParams)

  const open = useCallback((id: string) => setParams({ case: id }), [setParams])
  const close = useCallback(() => setParams({ case: null }), [setParams])

  return { caseId, open, close }
}
