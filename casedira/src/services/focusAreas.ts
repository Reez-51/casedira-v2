import type { CreateFocusAreaBody, UpdateFocusAreaBody } from '../forms/focusArea.ts'
import type { HttpClient } from '../http/client.ts'
import { asRecord, invalidResponse, text } from './teamParse.ts'

/**
 * The focus-area calls. No React, and it takes the HTTP client as an argument, so the unit tests
 * drive it with a fake server.
 *
 *   GET   /focus-areas        every focus area (any staff); `active=true` for a picker, `false` for the retired
 *   POST  /focus-areas        create one (manage_focus_areas); carries an Idempotency-Key
 *   PATCH /focus-areas/{id}   rename, describe, retire (`active:false`) or restore (manage_focus_areas)
 *
 * There is no delete: a retired area leaves the public form and cannot be newly assigned, but the
 * people who have it keep it and old submissions keep their category.
 */

export interface FocusAreaItem {
  id: string
  name: string
  description: string | null
  /** `false` = retired. */
  active: boolean
  createdAt: string | null
}

export function parseFocusArea(raw: unknown): FocusAreaItem | null {
  const r = asRecord(raw)
  if (!r || typeof r.id !== 'string' || typeof r.name !== 'string') return null
  return {
    id: r.id,
    name: r.name,
    description: text(r.description) || null,
    active: typeof r.active === 'boolean' ? r.active : true,
    createdAt: text(r.created_at),
  }
}

export function parseFocusAreas(raw: unknown): FocusAreaItem[] {
  const list = asRecord(raw)?.focus_areas
  if (!Array.isArray(list)) return []
  return list.map(parseFocusArea).filter((area): area is FocusAreaItem => area !== null)
}

export function createFocusAreasApi(client: HttpClient) {
  return {
    /** `active` omitted = all (retired ones included), `true` = only active, `false` = only retired. */
    async list(filter: { active?: boolean } = {}, signal?: AbortSignal): Promise<FocusAreaItem[]> {
      const data = await client.get('/focus-areas', { query: { active: filter.active }, signal })
      return parseFocusAreas(data)
    },

    /** `idempotencyKey`: hold one per form (createIdempotencyKeeper) so a double click or a retry creates ONE area. */
    async create(body: CreateFocusAreaBody, idempotencyKey: string, signal?: AbortSignal): Promise<FocusAreaItem> {
      const data = await client.post('/focus-areas', body, { idempotencyKey, signal })
      const area = parseFocusArea(asRecord(data)?.focus_area)
      if (!area) throw invalidResponse()
      return area
    },

    async update(id: string, body: UpdateFocusAreaBody, signal?: AbortSignal): Promise<FocusAreaItem> {
      const data = await client.patch(`/focus-areas/${encodeURIComponent(id)}`, body, { signal })
      const area = parseFocusArea(asRecord(data)?.focus_area)
      if (!area) throw invalidResponse()
      return area
    },
  }
}

export type FocusAreasApi = ReturnType<typeof createFocusAreasApi>
