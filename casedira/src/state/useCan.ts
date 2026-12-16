import { useCallback } from 'react'
import { can, type Access } from '../permissions'
import { useApp } from './AppContext'

/**
 * `const can = useCan()` -> `can(access, params?)`: may the signed-in person open a screen that
 * needs `access`? (See src/permissions.ts. This only decides what to show; the server enforces.)
 */
export function useCan() {
  const { user } = useApp()

  return useCallback(
    (access?: Access, params?: Readonly<Record<string, string | undefined>>) =>
      can(user, access, params),
    [user],
  )
}
