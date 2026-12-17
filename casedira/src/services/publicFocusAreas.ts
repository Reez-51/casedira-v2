import type { HttpClient } from '../http/client.ts'

/**
 * `GET /public/focus-areas`: the categories the two public forms offer (no login). Only active
 * ones, A to Z, and only `id`, `name` and `description` (which is public: staff do not put internal
 * notes in it). The answer "may be cached for a minute", so it is the one GET that is allowed to use
 * the browser's cache. Limit: 60 requests a minute per address.
 */
export interface PublicFocusArea {
  id: string
  name: string
  description: string | null
}

export function createPublicFocusAreasApi(client: HttpClient) {
  return {
    async list(signal?: AbortSignal): Promise<PublicFocusArea[]> {
      const data = await client.get<{ focus_areas?: unknown }>('/public/focus-areas', {
        auth: false,
        refreshOnExpiry: false,
        cache: 'default',
        signal,
      })
      const areas: PublicFocusArea[] = []
      for (const raw of Array.isArray(data?.focus_areas) ? data.focus_areas : []) {
        if (!raw || typeof raw !== 'object') continue
        const r = raw as Record<string, unknown>
        if (typeof r.id !== 'string' || typeof r.name !== 'string' || !r.name.trim()) continue
        areas.push({ id: r.id, name: r.name, description: typeof r.description === 'string' && r.description.trim() ? r.description : null })
      }
      return areas
    },
  }
}

export type PublicFocusAreasApi = ReturnType<typeof createPublicFocusAreasApi>
