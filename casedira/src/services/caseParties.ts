import type { PartyBody, PartyPatch, PartyRole } from '../forms/party.ts'
import { PARTY_ROLES } from '../forms/party.ts'
import type { HttpClient } from '../http/client.ts'
import { enc, invalidResponse, isRec, readOneOf, readPerson, readString, type PersonRef } from './caseReaders.ts'

/**
 * The other people in a matter (the opposing party, witnesses, counsel). No React; it takes the HTTP
 * client, so the unit tests drive it with a fake server.
 *
 *   GET    /cases/{id}/parties             anyone who may see the case (else 404), oldest first
 *   POST   /cases/{id}/parties             add one   (idempotent: send an Idempotency-Key)
 *   PATCH  /cases/{id}/parties/{partyId}   change    (send only what changed; null clears an optional field)
 *   DELETE /cases/{id}/parties/{partyId}   remove    (written to the case history with the name)
 *
 * Adding, changing and removing are "allowed for only a paralegal assigned to the case, or a
 * supervisor with edit_cases AND view_all_cases": anybody else gets 403.
 */

export interface CaseParty {
  id: string
  role: PartyRole
  name: string
  organization: string | null
  email: string | null
  /** E.164 (the server normalises what was typed). */
  phone: string | null
  notes: string | null
  createdBy: PersonRef | null
  createdAt: string
  updatedAt: string
}

export function parseParty(raw: unknown): CaseParty | null {
  if (!isRec(raw) || typeof raw.id !== 'string' || typeof raw.name !== 'string') return null
  return {
    id: raw.id,
    // An unknown role is shown as "Other" rather than hiding the person.
    role: readOneOf<PartyRole>(raw.role, PARTY_ROLES) ?? 'other',
    name: raw.name,
    organization: readString(raw.organization),
    email: readString(raw.email),
    phone: readString(raw.phone),
    notes: readString(raw.notes),
    createdBy: readPerson(raw.created_by),
    createdAt: readString(raw.created_at) ?? '',
    updatedAt: readString(raw.updated_at) ?? '',
  }
}

function partyOf(data: unknown): CaseParty {
  const party = isRec(data) ? parseParty(data.party) : null
  if (!party) throw invalidResponse()
  return party
}

export function createCasePartiesApi(client: HttpClient) {
  const base = (caseId: string) => `/cases/${enc(caseId)}/parties`

  return {
    async list(caseId: string, signal?: AbortSignal): Promise<CaseParty[]> {
      const data = await client.get<{ parties?: unknown }>(base(caseId), { signal })
      const parties = isRec(data) && Array.isArray(data.parties) ? data.parties : null
      if (!parties) throw invalidResponse()
      return parties.flatMap((raw) => parseParty(raw) ?? [])
    },

    /** `idempotencyKey`: hold one per form (createIdempotencyKeeper) so a retry after a lost answer adds ONE party. */
    async add(caseId: string, body: PartyBody, idempotencyKey: string, signal?: AbortSignal): Promise<CaseParty> {
      return partyOf(await client.post(base(caseId), body, { idempotencyKey, signal }))
    },

    async update(caseId: string, partyId: string, patch: PartyPatch, signal?: AbortSignal): Promise<CaseParty> {
      return partyOf(await client.patch(`${base(caseId)}/${enc(partyId)}`, patch, { signal }))
    },

    /** Resolves on any 2xx (the documented answer is `{ id, removed: true }`); a failure throws. */
    async remove(caseId: string, partyId: string, signal?: AbortSignal): Promise<void> {
      await client.delete(`${base(caseId)}/${enc(partyId)}`, { signal })
    },
  }
}

export type CasePartiesApi = ReturnType<typeof createCasePartiesApi>
