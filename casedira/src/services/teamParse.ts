import { ApiError, describeFailure } from '../http/errors.ts'

/**
 * Small readers for the answers of the team and focus-area endpoints. The answer is data from
 * outside: read what is needed, tolerate what is missing, and never trust a value to have the type
 * the documentation says. No React, no DOM.
 */

export type Raw = Record<string, unknown>

export const asRecord = (value: unknown): Raw | null => (value && typeof value === 'object' && !Array.isArray(value) ? (value as Raw) : null)

export const text = (value: unknown): string | null => (typeof value === 'string' ? value : null)

export const textOr = (value: unknown, fallback: string): string => (typeof value === 'string' && value !== '' ? value : fallback)

/** The server's paging, in its own field names (so `Pagination` and `src/pagination.ts` take it as is). */
export interface Paging {
  page: number
  limit: number
  total: number
  total_pages: number
}

const whole = (value: unknown, fallback: number, min: number): number =>
  typeof value === 'number' && Number.isFinite(value) ? Math.max(min, Math.trunc(value)) : fallback

/** `rows` is how many rows came back: the fallback when the server's `pagination` is missing or odd. */
export function parsePaging(raw: unknown, rows: number): Paging {
  const r = asRecord(raw) ?? {}
  const total = whole(r.total, rows, 0)
  return {
    page: whole(r.page, 1, 1),
    limit: whole(r.limit, Math.max(1, rows), 1),
    total,
    total_pages: whole(r.total_pages, total > 0 ? 1 : 0, 0),
  }
}

/** The answer was not what the documentation says it is (a 2xx with an unusable body). */
export const invalidResponse = () => new ApiError(describeFailure({ status: 200, code: 'INVALID_RESPONSE' }), 'INVALID_RESPONSE', 200)
