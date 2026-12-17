import { ApiError, describeFailure } from '../http/errors.ts'

/*
 * Reading what the submissions and applications endpoints answer with. An answer is data from outside:
 * keep what we recognise, tolerate what is missing, and never trust a field to be the type the
 * documentation says. Pure (no React, no DOM), so the unit tests run it as is.
 */

export type Raw = Record<string, unknown>

export const isRecord = (value: unknown): value is Raw => typeof value === 'object' && value !== null && !Array.isArray(value)

export const asString = (value: unknown, fallback = ''): string => (typeof value === 'string' ? value : fallback)
export const asStringOrNull = (value: unknown): string | null => (typeof value === 'string' ? value : null)
export const asBool = (value: unknown, fallback = false): boolean => (typeof value === 'boolean' ? value : fallback)
export const asInt = (value: unknown, fallback = 0): number =>
  typeof value === 'number' && Number.isFinite(value) ? Math.trunc(value) : fallback
export const asIntOrNull = (value: unknown): number | null =>
  typeof value === 'number' && Number.isFinite(value) ? Math.trunc(value) : null
export const asArray = (value: unknown): unknown[] => (Array.isArray(value) ? value : [])
export const asStringArray = (value: unknown): string[] => asArray(value).filter((v): v is string => typeof v === 'string')

/** `{ id, name, active }`: a focus area as a submission / application / case carries it. */
export interface FocusAreaRef {
  id: string
  name: string
  /** `false` = retired. */
  active: boolean
}

/** Someone from the staff, as the history and "reviewed by" show them. `full_name` is null without `view_staff`. */
export interface PersonRef {
  id: string | null
  full_name: string | null
}

/** The server's paging, as `GET /submissions` and `GET /applications` report it. */
export interface PageInfo {
  page: number
  limit: number
  total: number
  total_pages: number
}

export function parseFocusArea(raw: unknown): FocusAreaRef | null {
  if (!isRecord(raw) || typeof raw.id !== 'string' || typeof raw.name !== 'string') return null
  // `active` is documented as required; a missing one is read as "in use" rather than hiding the area.
  return { id: raw.id, name: raw.name, active: asBool(raw.active, true) }
}

export function parseFocusAreas(raw: unknown): FocusAreaRef[] {
  return asArray(raw).flatMap((item) => {
    const area = parseFocusArea(item)
    return area ? [area] : []
  })
}

/**
 * `null` means "nobody": the form itself, the applicant or the server. An object with neither an id nor
 * a name (what a null person can look like in a table) also means nobody.
 */
export function parsePerson(raw: unknown): PersonRef | null {
  if (!isRecord(raw)) return null
  const id = asStringOrNull(raw.id)
  const full_name = asStringOrNull(raw.full_name)
  return id === null && full_name === null ? null : { id, full_name }
}

/** The server's `pagination`; when it is missing, one page holding what we got. */
export function parsePageInfo(raw: unknown, count: number, requested: { page: number; limit: number }): PageInfo {
  if (!isRecord(raw)) return { page: requested.page, limit: requested.limit, total: count, total_pages: 1 }
  const limit = Math.max(1, asInt(raw.limit, requested.limit))
  const total = Math.max(0, asInt(raw.total, count))
  return {
    page: Math.max(1, asInt(raw.page, requested.page)),
    limit,
    total,
    total_pages: Math.max(0, asInt(raw.total_pages, Math.ceil(total / limit))),
  }
}

export const invalidResponse = () => new ApiError(describeFailure({ status: 200, code: 'INVALID_RESPONSE' }), 'INVALID_RESPONSE', 200)

/** The documented bounds of the `q` search of both lists: "length 2-100". */
export const SEARCH_MIN_LENGTH = 2
export const SEARCH_MAX_LENGTH = 100

/** The `q` to send: trimmed, and `undefined` when it is too short for the server (a 1-character search is a 400). */
export function searchTerm(q: string | null | undefined): string | undefined {
  const term = (q ?? '').trim().slice(0, SEARCH_MAX_LENGTH)
  return term.length >= SEARCH_MIN_LENGTH ? term : undefined
}

/** `limit` is 1 to 100, `page` at least 1. */
export const clampPage = (page: number | undefined) => Math.max(1, Math.trunc(page ?? 1) || 1)
export const clampLimit = (limit: number | undefined, fallback = 20) => Math.min(100, Math.max(1, Math.trunc(limit ?? fallback) || fallback))
