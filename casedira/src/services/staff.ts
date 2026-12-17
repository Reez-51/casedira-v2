import { searchTerm, type ProfileBody, type RoleBody } from '../forms/staff.ts'
import type { HttpClient } from '../http/client.ts'
import { parseFocusArea } from './focusAreas.ts'
import { asRecord, invalidResponse, parsePaging, text, textOr, type Paging, type Raw } from './teamParse.ts'

/**
 * The team calls. No React, and it takes the HTTP client as an argument, so the unit tests drive it
 * with a fake server.
 *
 *   GET   /staff                      the team, paged (view_staff)
 *   GET   /staff/history              the audit trail, paged (view_staff)
 *   GET   /staff/{id}                 one person (view_staff, or your own)
 *   PATCH /staff/{id}                 name / title (view_staff + edit_paralegals | manage_supervisors)
 *   PATCH /staff/{id}/status          suspend / reactivate (view_staff + manage_paralegal_status | manage_supervisors)
 *   PATCH /staff/{id}/permissions     the COMPLETE permission set, or a preset (view_staff + manage_supervisors)
 *   PATCH /staff/{id}/role            promote / demote (view_staff + manage_supervisors)
 *   GET   /staff/{id}/focus-areas     a paralegal's focus areas
 *   PUT   /staff/{id}/focus-areas     REPLACE them (view_staff + manage_paralegal_focus)
 *
 * (Inviting people and resending an invitation are in `invitations.ts`.) The server decides who may
 * do what; its refusal is an `ApiError` (403 FORBIDDEN for "your own", "the Director", "a power you lack").
 */

export interface StaffFocusArea {
  id: string
  name: string
  /** `false`: a retired area the person still has. */
  active: boolean
}

export interface StaffMember {
  id: string
  email: string
  fullName: string
  /** `supervisor` or `paralegal`; anything else the server may add later is kept as is. */
  role: string
  /** A display label only: it grants nothing. */
  title: string | null
  /** `active` or `suspended`. */
  status: string
  /** What the person may do. Only keys that are `true` are granted. */
  permissions: Record<string, boolean>
  /** The Director is protected: nobody else can suspend, demote, rename or change their permissions. */
  isDirector: boolean
  createdAt: string | null
  /** `false`: invited, no password yet. `null`: could not be checked. */
  activated: boolean | null
  lastSignInAt: string | null
  /** Only filled for paralegals. */
  focusAreas: StaffFocusArea[]
}

export interface AssignedFocusArea {
  id: string
  name: string
  description: string | null
  active: boolean
  createdAt: string | null
  assignedAt: string | null
  /** Who gave it: an id (the person may no longer exist), or null. */
  assignedBy: string | null
}

export interface PersonRef {
  id: string
  fullName: string
}

export interface HistoryEntry {
  id: string
  createdAt: string | null
  /** `created`, `status_changed`, `role_changed`, `permissions_changed`, `name_changed`, `title_changed`, or a newer one. */
  action: string
  details: Raw
  /** `null` = the technical team or the server itself (the first Director, an invitation). */
  actor: PersonRef | null
  target: PersonRef | null
}

export interface StaffListQuery {
  role?: 'supervisor' | 'paralegal'
  status?: 'active' | 'suspended'
  /** Shorter than 2 characters is not sent (the API refuses it). */
  q?: string
  page?: number
  limit?: number
}

export interface HistoryQuery {
  targetId?: string
  actorId?: string
  action?: string
  page?: number
  limit?: number
}

export type PermissionsChange = { permissions: Record<string, boolean> } | { preset: 'supervisor_standard' | 'supervisor_full' }

function parseFocusSummary(raw: unknown): StaffFocusArea | null {
  const r = asRecord(raw)
  if (!r || typeof r.id !== 'string' || typeof r.name !== 'string') return null
  return { id: r.id, name: r.name, active: typeof r.active === 'boolean' ? r.active : true }
}

function parsePermissions(raw: unknown): Record<string, boolean> {
  const out: Record<string, boolean> = {}
  for (const [key, value] of Object.entries(asRecord(raw) ?? {})) if (typeof value === 'boolean') out[key] = value
  return out
}

export function parseStaffMember(raw: unknown): StaffMember | null {
  const r = asRecord(raw)
  if (!r || typeof r.id !== 'string' || r.id === '') return null
  const email = text(r.email) ?? ''
  return {
    id: r.id,
    email,
    fullName: textOr(r.full_name, email || 'Unnamed'),
    role: textOr(r.role, 'unknown'),
    title: text(r.title) || null,
    status: textOr(r.status, 'active'),
    permissions: parsePermissions(r.permissions),
    isDirector: r.is_director === true,
    createdAt: text(r.created_at),
    activated: typeof r.activated === 'boolean' ? r.activated : null,
    lastSignInAt: text(r.last_sign_in_at),
    focusAreas: Array.isArray(r.focus_areas) ? r.focus_areas.map(parseFocusSummary).filter((a): a is StaffFocusArea => a !== null) : [],
  }
}

function parseAssigned(raw: unknown): AssignedFocusArea | null {
  const base = parseFocusArea(raw)
  if (!base) return null
  const r = asRecord(raw) ?? {}
  return { ...base, assignedAt: text(r.assigned_at), assignedBy: text(r.assigned_by) }
}

const parseAssignedList = (data: unknown): AssignedFocusArea[] => {
  const list = asRecord(data)?.focus_areas
  return Array.isArray(list) ? list.map(parseAssigned).filter((a): a is AssignedFocusArea => a !== null) : []
}

function parsePersonRef(raw: unknown): PersonRef | null {
  const r = asRecord(raw)
  if (!r || typeof r.id !== 'string') return null
  return { id: r.id, fullName: textOr(r.full_name, 'A colleague') }
}

function parseHistoryEntry(raw: unknown, index: number): HistoryEntry | null {
  const r = asRecord(raw)
  if (!r || typeof r.action !== 'string') return null
  return {
    id: typeof r.id === 'number' || typeof r.id === 'string' ? String(r.id) : `row-${index}`,
    createdAt: text(r.created_at),
    action: r.action,
    details: asRecord(r.details) ?? {},
    actor: parsePersonRef(r.actor),
    target: parsePersonRef(r.target),
  }
}

export function createStaffApi(client: HttpClient) {
  const path = (id: string, tail = '') => `/staff/${encodeURIComponent(id)}${tail}`

  /** Every write that answers with the person: `{ user }`. */
  function person(data: unknown): StaffMember {
    const member = parseStaffMember(asRecord(data)?.user)
    if (!member) throw invalidResponse()
    return member
  }

  return {
    async list(query: StaffListQuery = {}, signal?: AbortSignal): Promise<{ staff: StaffMember[]; pagination: Paging }> {
      const data = await client.get('/staff', {
        query: { role: query.role, status: query.status, q: query.q === undefined ? undefined : searchTerm(query.q), page: query.page, limit: query.limit },
        signal,
      })
      const list = asRecord(data)?.staff
      const staff = Array.isArray(list) ? list.map(parseStaffMember).filter((m): m is StaffMember => m !== null) : []
      return { staff, pagination: parsePaging(asRecord(data)?.pagination, staff.length) }
    },

    async history(query: HistoryQuery = {}, signal?: AbortSignal): Promise<{ history: HistoryEntry[]; pagination: Paging }> {
      const data = await client.get('/staff/history', {
        query: { target_id: query.targetId, actor_id: query.actorId, action: query.action, page: query.page, limit: query.limit },
        signal,
      })
      const list = asRecord(data)?.history
      const history = Array.isArray(list) ? list.map(parseHistoryEntry).filter((e): e is HistoryEntry => e !== null) : []
      return { history, pagination: parsePaging(asRecord(data)?.pagination, history.length) }
    },

    async get(id: string, signal?: AbortSignal): Promise<StaffMember> {
      return person(await client.get(path(id), { signal }))
    },

    /** Send only the fields that changed. Anything else in the body would be ignored by the server. */
    async update(id: string, body: ProfileBody, signal?: AbortSignal): Promise<StaffMember> {
      return person(await client.patch(path(id), body, { signal }))
    },

    /** "A suspended person is refused on their very next request... Nothing is deleted." Setting the status they already have is fine. */
    async setStatus(id: string, status: 'active' | 'suspended', signal?: AbortSignal): Promise<StaffMember> {
      return person(await client.patch(path(id, '/status'), { status }, { signal }))
    },

    /**
     * EITHER a `preset` (supervisors only) OR the complete `permissions` set ("whatever is not true is
     * off, so send the full set the screen shows"), never both. Takes effect on their next request.
     */
    async setPermissions(id: string, change: PermissionsChange, signal?: AbortSignal): Promise<StaffMember> {
      return person(await client.patch(path(id, '/permissions'), change, { signal }))
    },

    /** Promote (`title` required) or demote (only `role`). The server changes role, permissions and title together. */
    async setRole(id: string, body: RoleBody, signal?: AbortSignal): Promise<StaffMember> {
      return person(await client.patch(path(id, '/role'), body, { signal }))
    },

    async focusAreas(id: string, signal?: AbortSignal): Promise<AssignedFocusArea[]> {
      return parseAssignedList(await client.get(path(id, '/focus-areas'), { signal }))
    },

    /** REPLACES the whole set: send the full list, `[]` removes them all. All or nothing. */
    async replaceFocusAreas(id: string, focusAreaIds: readonly string[], signal?: AbortSignal): Promise<AssignedFocusArea[]> {
      const data = await client.put(path(id, '/focus-areas'), { focus_area_ids: [...focusAreaIds] }, { signal })
      return parseAssignedList(data)
    },
  }
}

export type StaffApi = ReturnType<typeof createStaffApi>
