import { ApiError, describeFailure } from '../http/errors.ts'

/*
 * Small readers for the answers of the case endpoints (parties, documents, tasks, the case's team).
 * An answer is data from outside: each reader takes what it recognises, tolerates a missing or
 * null field, and never trusts a string to be one of the values the type promises. No React, no DOM.
 */

export type Rec = Record<string, unknown>

export const isRec = (value: unknown): value is Rec => !!value && typeof value === 'object' && !Array.isArray(value)

/** A string, or `null` for anything else. */
export const readString = (value: unknown): string | null => (typeof value === 'string' ? value : null)

/** One of the allowed strings, or `null`. */
export function readOneOf<T extends string>(value: unknown, allowed: readonly T[]): T | null {
  return typeof value === 'string' && (allowed as readonly string[]).includes(value) ? (value as T) : null
}

/** A whole number >= `min`, or `fallback`. */
export function readInt(value: unknown, fallback: number, min = 0): number {
  return typeof value === 'number' && Number.isFinite(value) && value >= min ? Math.trunc(value) : fallback
}

/** `{ id, full_name }` as the API shows a person. `full_name` is null when you may not see staff profiles. */
export interface PersonRef {
  id: string
  fullName: string | null
}

export function readPerson(raw: unknown): PersonRef | null {
  if (!isRec(raw) || typeof raw.id !== 'string' || raw.id === '') return null
  return { id: raw.id, fullName: typeof raw.full_name === 'string' && raw.full_name.trim() !== '' ? raw.full_name : null }
}

/** The server's paging of a list: the client follows it and never re-slices a page. */
export interface PageInfo {
  page: number
  limit: number
  total: number
  total_pages: number
}

export function readPageInfo(raw: unknown, count: number): PageInfo {
  const r = isRec(raw) ? raw : {}
  return {
    page: readInt(r.page, 1, 1),
    limit: readInt(r.limit, Math.max(count, 1), 1),
    total: readInt(r.total, count),
    total_pages: readInt(r.total_pages, 1, 1),
  }
}

/** The answer was not the shape the documentation promises. */
export const invalidResponse = () =>
  new ApiError(describeFailure({ status: 200, code: 'INVALID_RESPONSE' }), 'INVALID_RESPONSE', 200)

export const enc = encodeURIComponent
