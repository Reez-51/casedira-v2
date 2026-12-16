/** Query-string values the API understands. `undefined`, `null` and `''` mean "not set" and are left out. */
export type QueryValue = string | number | boolean | null | undefined
export type QueryParams = Readonly<Record<string, QueryValue | readonly QueryValue[]>>

/**
 * `{ page: 2, urgent: true, q: '' }` -> `page=2&urgent=true`. Booleans are `true`/`false` as the API
 * documents them. An array repeats the key. No leading `?`.
 */
export function buildQuery(params: QueryParams | object | undefined): string {
  const search = new URLSearchParams()
  for (const [key, raw] of Object.entries(params ?? {})) {
    const values: unknown[] = Array.isArray(raw) ? raw : [raw]
    for (const value of values) {
      if (value === undefined || value === null || value === '') continue
      search.append(key, String(value))
    }
  }
  return search.toString()
}
