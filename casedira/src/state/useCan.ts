import { useCallback } from 'react'
import { accessOf, type AbilityName } from '../abilities'
import { can, type Access } from '../permissions'
import { useApp } from './AppContext'

/**
 * `const can = useCan()` -> `can(rule, params?)`: may the signed-in person do what `rule` needs?
 *
 * `rule` is the NAME of an ability (`can('createCase')`; the table is `src/abilities.ts`, the one place
 * that says who may do what) or, for a route's own `access`, an `Access`. Do not type permission keys
 * into a component: add or reuse an ability. This only decides what to show; the server enforces.
 */
export function useCan() {
  const { user } = useApp()

  return useCallback(
    (rule?: AbilityName | Access, params?: Readonly<Record<string, string | undefined>>) =>
      can(user, typeof rule === 'string' ? accessOf(rule) : rule, params),
    [user],
  )
}
