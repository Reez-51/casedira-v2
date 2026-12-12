import { useCallback, useMemo } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import {
  applyParams,
  changedKeys,
  parseParams,
  pickParams,
  toSearch,
  type ParamSchema,
  type ParamShape,
  type Params,
} from './params'

export interface SetOptions {
  /** Override the history mode. By default it comes from the `history` of the params that changed. */
  replace?: boolean
}

/** Either the keys to change, or a function from the current values to the keys to change. */
export type ParamsPatch<S extends ParamShape> =
  | Partial<Params<S>>
  | ((prev: Params<S>) => Partial<Params<S>>)

export type SetParams<S extends ParamShape> = (patch: ParamsPatch<S>, options?: SetOptions) => void

/**
 * Typed, URL-backed state for one schema.
 *
 *   const [{ q, page }, setFilters] = useUrlParams(filters)
 *   setFilters({ q: 'land', page: 1 })              // change several at once
 *   setFilters((prev) => ({ page: prev.page + 1 })) // based on the latest value
 *   setFilters({ q: undefined })                    // reset to default (removed from the URL)
 *
 * - `values` only gets a new identity when THIS schema's params change, so it is safe in
 *   dependency arrays even while other features update their own params.
 * - Setting is safe to do from several components in the same event: every update is applied
 *   on top of the live URL, never on a stale render's copy.
 * - Setting something that changes nothing doesn't touch history.
 * - Other params, the path and the #hash are left alone.
 * - Assumes a router that updates `window.location` synchronously (BrowserRouter does). If the
 *   app ever moves to a data router, re-run the batching test in tests/ (see CLAUDE.md).
 */
export function useUrlParams<S extends ParamShape>(
  schema: ParamSchema<S>,
): readonly [Params<S>, SetParams<S>] {
  const { search } = useLocation()
  const navigate = useNavigate()

  // Re-parse only when this schema's own slice of the query string changes.
  const slice = pickParams(schema, search).toString()
  const values = useMemo(() => parseParams(schema, slice), [schema, slice])

  const set = useCallback<SetParams<S>>(
    (patch, options) => {
      const base = new URLSearchParams(window.location.search) // the LIVE url, not a stale render
      const prev = parseParams(schema, base)
      const next = applyParams(base, schema, typeof patch === 'function' ? patch(prev) : patch)
      if (next.toString() === base.toString()) return // nothing changed: no history entry

      const replace =
        options?.replace ??
        !changedKeys(schema, prev, parseParams(schema, next)).some(
          (key) => schema.shape[key].history === 'push',
        )
      navigate({ search: toSearch(next), hash: window.location.hash }, { replace })
    },
    [schema, navigate],
  )

  return [values, set]
}

/** One param of a schema: `const [page, setPage] = useUrlParam(filters, 'page')`. */
export function useUrlParam<S extends ParamShape, K extends keyof S & string>(
  schema: ParamSchema<S>,
  key: K,
) {
  const [values, set] = useUrlParams(schema)

  const setOne = useCallback(
    (
      value: Params<S>[K] | undefined | ((prev: Params<S>[K]) => Params<S>[K]),
      options?: SetOptions,
    ) =>
      set(
        (prev) =>
          ({
            [key]: typeof value === 'function' ? (value as (p: Params<S>[K]) => Params<S>[K])(prev[key]) : value,
          }) as Partial<Params<S>>,
        options,
      ),
    [set, key],
  )

  return [values[key], setOne] as const
}
