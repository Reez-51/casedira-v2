import type { ParalegalInviteBody, SupervisorInviteBody } from '../forms/invite.ts'
import type { HttpClient } from '../http/client.ts'
import { ApiError, describeFailure } from '../http/errors.ts'

/**
 * Everything the invitation workflow asks of the backend, and nothing else. No React in here, and
 * it takes the HTTP client as an argument, so the unit tests drive it with a fake server.
 *
 *   POST /staff/paralegals           invite a paralegal            (onboard_paralegals)
 *   POST /staff/supervisors          invite a supervisor           (manage_supervisors)
 *   POST /staff/{id}/resend-invite   send a fresh link             (onboard_paralegals | manage_supervisors)
 *   GET  /staff                      who has not activated yet     (view_staff)
 *   POST /auth/accept-invite         the invited person chooses a password (public)
 *
 * The token itself is created and emailed by the backend; the frontend only ever receives it in the
 * `#token=` of the emailed link and sends it back once. The server decides what it means.
 */

export type StaffRole = 'supervisor' | 'paralegal'

export interface InvitedPerson {
  id: string
  email: string
  fullName: string
  role: StaffRole
  title: string | null
  status: string
  /** `false`: invited, no password chosen yet. `null`: the API could not check (or did not say). */
  activated: boolean | null
}

export interface InviteResult {
  person: InvitedPerson
  /** `false`: the account exists but the email could not be delivered: use "Resend". */
  emailSent: boolean
}

export interface AcceptedInvite {
  /** The activated account's email (the sign-in form is pre-filled with it). */
  email: string
  message: string
}

/** The answer is data from outside: read what we need and ignore the rest. */
function parsePerson(raw: unknown, fallbackRole?: StaffRole): InvitedPerson | null {
  if (!raw || typeof raw !== 'object') return null
  const r = raw as Record<string, unknown>
  if (typeof r.id !== 'string' || typeof r.email !== 'string') return null
  const role: StaffRole | undefined = r.role === 'supervisor' || r.role === 'paralegal' ? r.role : fallbackRole
  if (!role) return null
  return {
    id: r.id,
    email: r.email,
    fullName: typeof r.full_name === 'string' && r.full_name ? r.full_name : r.email,
    role,
    title: typeof r.title === 'string' ? r.title : null,
    status: typeof r.status === 'string' ? r.status : 'active',
    activated: typeof r.activated === 'boolean' ? r.activated : null,
  }
}

const invalidResponse = () =>
  new ApiError(describeFailure({ status: 200, code: 'INVALID_RESPONSE' }), 'INVALID_RESPONSE', 200)

/** `GET /staff` is read a page at a time (at most 100). A team this size is a handful of pages. */
const STAFF_PAGE_SIZE = 100
const MAX_STAFF_PAGES = 10

export function createInvitationsApi(client: HttpClient) {
  async function invite(
    path: string,
    body: ParalegalInviteBody | SupervisorInviteBody,
    role: StaffRole,
    idempotencyKey: string,
    signal?: AbortSignal,
  ): Promise<InviteResult> {
    const data = await client.post<{ user?: unknown; email_sent?: unknown }>(path, body, { idempotencyKey, signal })
    const person = parsePerson(data?.user, role)
    if (!person) throw invalidResponse()
    // Just created, so it has not been activated, whatever the (shorter) invite answer says.
    return { person: { ...person, activated: false }, emailSent: data?.email_sent === true }
  }

  return {
    /**
     * `idempotencyKey` is required: hold one per form (createIdempotencyKeeper) so a double click or a
     * retry after a lost answer creates ONE account and returns the original answer.
     */
    inviteParalegal: (body: ParalegalInviteBody, idempotencyKey: string, signal?: AbortSignal) =>
      invite('/staff/paralegals', body, 'paralegal', idempotencyKey, signal),

    inviteSupervisor: (body: SupervisorInviteBody, idempotencyKey: string, signal?: AbortSignal) =>
      invite('/staff/supervisors', body, 'supervisor', idempotencyKey, signal),

    /** A fresh link for someone who has not activated yet. No body is needed. */
    async resendInvite(staffId: string, idempotencyKey: string, signal?: AbortSignal): Promise<{ emailSent: boolean }> {
      const data = await client.post<{ email_sent?: unknown }>(
        `/staff/${encodeURIComponent(staffId)}/resend-invite`,
        {},
        { idempotencyKey, signal },
      )
      return { emailSent: data?.email_sent === true }
    },

    /**
     * Active accounts whose `activated` is `false` (invited, no password yet). The list is read from
     * the server's pages and these rows are picked by the flag the API puts on each one: the API has
     * no filter for it. `truncated` is true if the team is larger than the pages we read.
     */
    async listAwaitingActivation(signal?: AbortSignal): Promise<{ people: InvitedPerson[]; truncated: boolean }> {
      const people: InvitedPerson[] = []
      let totalPages: number
      let page = 1
      do {
        const data = await client.get<{ staff?: unknown; pagination?: { total_pages?: unknown } }>('/staff', {
          query: { status: 'active', limit: STAFF_PAGE_SIZE, page },
          signal,
        })
        for (const raw of Array.isArray(data?.staff) ? data.staff : []) {
          const person = parsePerson(raw)
          if (person && person.activated === false) people.push(person)
        }
        totalPages = typeof data?.pagination?.total_pages === 'number' ? data.pagination.total_pages : 1
        page += 1
      } while (page <= totalPages && page <= MAX_STAFF_PAGES)
      return { people, truncated: totalPages > MAX_STAFF_PAGES }
    },

    /**
     * The invited person chooses a password. Public (no access token is sent), never retried by the
     * client (the token works once), and not idempotent: it is NOT one of the documented keyed POSTs.
     * The server answers 200 `{ email, message }` and does NOT sign anyone in: they log in next.
     * An invalid, used or expired link is `400 INVALID_TOKEN` (the API does not say which of the three).
     */
    async acceptInvite(token: string, newPassword: string, signal?: AbortSignal): Promise<AcceptedInvite> {
      const data = await client.post<{ email?: unknown; message?: unknown }>(
        '/auth/accept-invite',
        { token, new_password: newPassword },
        { auth: false, idempotencyKey: false, refreshOnExpiry: false, signal },
      )
      return {
        email: typeof data?.email === 'string' ? data.email : '',
        message:
          typeof data?.message === 'string' && data.message
            ? data.message
            : 'Your account is active. You can now log in with your new password.',
      }
    },
  }
}

export type InvitationsApi = ReturnType<typeof createInvitationsApi>
