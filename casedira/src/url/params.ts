/**
 * URL PARAMS ENGINE: pure core. No React, no router, no DOM (only `URLSearchParams`).
 *
 * Why this exists: the app keeps no browser storage, so the URL is the one place UI state can
 * survive a reload and be shared. This file turns the raw, user-editable query string into
 * typed values and back:
 *
 *   - A URL is UNTRUSTED INPUT. Parsing never throws: anything missing, malformed, too long or
 *     out of range quietly becomes the param's default.
 *   - Values equal to their default are left out of the URL, so URLs stay short and canonical.
 *   - Params this schema doesn't know about (other features', tracking, etc.) are never touched.
 *
 *   const filters = defineParams('filters', {
 *     q: param.string(''),
 *     page: param.int(1, { min: 1, history: 'push' }),
 *     sort: param.oneOf(['new', 'old'], 'new'),
 *   })
 *   parseParams(filters, '?page=3&sort=bogus')  // { q: '', page: 3, sort: 'new' }
 *   withParams('?page=3', filters, { q: 'land' }) // '?page=3&q=land'
 */

export type HistoryMode = 'push' | 'replace'

/** One URL param: its default plus how to read it from, and write it to, the query string. */
export interface ParamDef<T> {
  readonly default: T
  /**
   * How changing this param affects browser history. 'replace' (default) is right for things
   * like typing in a search box; use 'push' for changes the Back button should undo.
   */
  readonly history: HistoryMode
  /** `raw` = every value of the key (possibly none). Return `undefined` for missing/invalid. */
  parse(raw: readonly string[]): T | undefined
  /** The values to write for the key. An empty array means "omit the key". */
  format(value: T): string[]
}

interface BaseOptions {
  history?: HistoryMode
}

function make<T>(
  fallback: T,
  options: BaseOptions | undefined,
  parse: (raw: readonly string[]) => T | undefined,
  format: (value: T) => string[],
): ParamDef<T> {
  return Object.freeze({ default: fallback, history: options?.history ?? 'replace', parse, format })
}

/** Regexps with the g/y flags remember a position between calls: strip them. */
const stateless = (re: RegExp) => new RegExp(re.source, re.flags.replace(/[gy]/g, ''))

/* ---------------------------------------------------------------- param types */

export interface StringOptions extends BaseOptions {
  /** Longer values are treated as invalid. Default 200. */
  maxLength?: number
  /** Values that don't match are treated as invalid. */
  pattern?: RegExp
}

/** `param.string('')` -> string.  `param.string(null)` -> string | null (an optional param). */
function string<D extends string | null>(fallback: D, options: StringOptions = {}) {
  const maxLength = options.maxLength ?? 200
  const pattern = options.pattern && stateless(options.pattern)
  return make<string | D>(
    fallback,
    options,
    (raw) => {
      const value = raw[0]
      if (value === undefined || value.length > maxLength) return undefined
      if (pattern && !pattern.test(value)) return undefined
      return value
    },
    (value) => (value === null ? [] : [value]),
  )
}

export interface IntOptions extends BaseOptions {
  /** Out-of-range numbers are clamped, not rejected. */
  min?: number
  max?: number
}

/** `param.int(1, { min: 1 })` -> number.  `param.int(null)` -> number | null. */
function int<D extends number | null>(fallback: D, options: IntOptions = {}) {
  const min = options.min ?? Number.MIN_SAFE_INTEGER
  const max = options.max ?? Number.MAX_SAFE_INTEGER
  return make<number | D>(
    fallback,
    options,
    (raw) => {
      const value = raw[0]
      // <= 15 digits is always a safe integer.
      if (value === undefined || !/^-?\d{1,15}$/.test(value)) return undefined
      return Math.min(max, Math.max(min, Number(value)))
    },
    (value) => (value === null ? [] : [String(value)]),
  )
}

/** Reads 1/true and 0/false; writes 1/0. */
function bool(fallback: boolean, options?: BaseOptions) {
  return make<boolean>(
    fallback,
    options,
    (raw) => {
      const value = raw[0]
      if (value === '1' || value === 'true') return true
      if (value === '0' || value === 'false') return false
      return undefined
    },
    (value) => [value ? '1' : '0'],
  )
}

/** One of a fixed set of strings. `param.oneOf(['new', 'old'], 'new')`; the default may be `null`. */
function oneOf<const E extends readonly string[], D extends E[number] | null>(
  values: E,
  fallback: D,
  options?: BaseOptions,
) {
  const allowed: readonly string[] = values
  return make<E[number] | D>(
    fallback,
    options,
    (raw) => {
      const value = raw[0]
      return value !== undefined && allowed.includes(value) ? (value as E[number]) : undefined
    },
    (value) => (value === null ? [] : [value]),
  )
}

export interface ListOptions<E extends string> extends BaseOptions {
  /** Only these values are accepted (anything else is dropped). */
  allowed?: readonly E[]
  /** At most this many items are kept. Default 20. */
  max?: number
  /** Longer items are dropped. Default 100. */
  maxLength?: number
}

/** Repeated keys: `?tag=a&tag=b`. Duplicates and invalid items are dropped. */
function list<E extends string = string>(fallback: readonly E[] = [], options: ListOptions<E> = {}) {
  const max = options.max ?? 20
  const maxLength = options.maxLength ?? 100
  const allowed: readonly string[] | undefined = options.allowed
  return make<readonly E[]>(
    Object.freeze([...fallback]),
    options,
    (raw) => {
      const out: E[] = []
      for (const item of raw) {
        if (item.length > maxLength || (allowed && !allowed.includes(item))) continue
        if (out.includes(item as E)) continue
        out.push(item as E)
        if (out.length >= max) break
      }
      return out.length ? Object.freeze(out) : undefined
    },
    (value) => [...value],
  )
}

export const param = { string, int, bool, oneOf, list }

/* --------------------------------------------------------------------- schema */

export type ParamShape = Record<string, ParamDef<unknown>>

export interface ParamSchema<S extends ParamShape = ParamShape> {
  readonly name: string
  readonly shape: Readonly<S>
}

/** The typed values of a schema: `Params<typeof filters>` -> `{ q: string; page: number; ... }`. */
export type Params<S extends ParamShape> = {
  [K in keyof S]: S[K] extends ParamDef<infer T> ? T : never
}

const KEY_PATTERN = /^[A-Za-z][\w-]*$/
/** Which schema owns each URL key, so two features can never silently fight over one. */
const owners = new Map<string, string>()

/**
 * Declare the params a feature owns. A key belongs to exactly ONE schema: defining it again
 * in another schema throws at startup, so collisions show up on day one, not in production.
 * (Re-running the same schema, e.g. on hot reload, is fine.)
 */
export function defineParams<S extends ParamShape>(name: string, shape: S): ParamSchema<S> {
  const keys = Object.keys(shape)
  for (const key of keys) {
    if (!KEY_PATTERN.test(key)) {
      throw new Error(`Invalid URL param name "${key}" in schema "${name}".`)
    }
    const owner = owners.get(key)
    if (owner !== undefined && owner !== name) {
      throw new Error(
        `URL param "${key}" is already owned by schema "${owner}"; schema "${name}" cannot reuse it.`,
      )
    }
  }
  for (const [key, owner] of owners) if (owner === name) owners.delete(key)
  for (const key of keys) owners.set(key, name)
  return Object.freeze({ name, shape: Object.freeze({ ...shape }) })
}

/* ------------------------------------------------------------------ operations */

const sameList = (a: readonly string[], b: readonly string[]) =>
  a.length === b.length && a.every((v, i) => v === b[i])

/** Read a schema's typed values out of a query string. Never throws. */
export function parseParams<S extends ParamShape>(
  schema: ParamSchema<S>,
  search: string | URLSearchParams,
): Params<S> {
  const source = typeof search === 'string' ? new URLSearchParams(search) : search
  const out: Record<string, unknown> = {}
  for (const [key, def] of Object.entries(schema.shape)) {
    const parsed = def.parse(source.getAll(key))
    out[key] = parsed === undefined ? def.default : parsed
  }
  return out as Params<S>
}

/**
 * Apply a patch on top of an existing query string and return the new one. Only the keys in
 * `patch` change: every other param (this schema's or not) keeps its value and position.
 * A key set to `undefined` resets to its default; defaults are removed from the URL.
 * Values are normalised through the param's own parser, so the URL can never hold something
 * the app would then read back differently.
 */
export function applyParams<S extends ParamShape>(
  base: string | URLSearchParams,
  schema: ParamSchema<S>,
  patch: Partial<Params<S>>,
): URLSearchParams {
  const next = new URLSearchParams(base)
  // Walk the SCHEMA's keys (not the patch's), so a given patch always writes the same URL,
  // whatever order its keys were written in. Keys that aren't in the schema are never touched.
  for (const [key, def] of Object.entries(schema.shape)) {
    if (!Object.hasOwn(patch, key)) continue
    const value = (patch as Record<string, unknown>)[key]

    const wanted = value === undefined ? def.default : value
    const normalised = def.parse(def.format(wanted)) ?? def.default
    const formatted = def.format(normalised)
    const values = sameList(formatted, def.format(def.default)) ? [] : formatted

    if (sameList(next.getAll(key), values)) continue
    if (values.length === 0) {
      next.delete(key)
    } else {
      next.set(key, values[0])
      for (const extra of values.slice(1)) next.append(key, extra)
    }
  }
  return next
}

/** `URLSearchParams` -> '?a=1&b=2', or '' when empty. */
export const toSearch = (params: URLSearchParams) => {
  const text = params.toString()
  return text ? `?${text}` : ''
}

/** Convenience: `applyParams` for a string in, string out. */
export function withParams<S extends ParamShape>(
  search: string | URLSearchParams,
  schema: ParamSchema<S>,
  patch: Partial<Params<S>>,
): string {
  return toSearch(applyParams(search, schema, patch))
}

/** Only this schema's params from a query string (everything else dropped). */
export function pickParams<S extends ParamShape>(
  schema: ParamSchema<S>,
  search: string | URLSearchParams,
): URLSearchParams {
  const source = typeof search === 'string' ? new URLSearchParams(search) : search
  const out = new URLSearchParams()
  for (const key of Object.keys(schema.shape)) {
    for (const value of source.getAll(key)) out.append(key, value)
  }
  return out
}

/** Which keys differ between two sets of values. */
export function changedKeys<S extends ParamShape>(
  schema: ParamSchema<S>,
  a: Params<S>,
  b: Params<S>,
): (keyof S & string)[] {
  return Object.keys(schema.shape).filter((key) => {
    const def = schema.shape[key]
    return !sameList(def.format((a as Record<string, unknown>)[key]), def.format((b as Record<string, unknown>)[key]))
  })
}
