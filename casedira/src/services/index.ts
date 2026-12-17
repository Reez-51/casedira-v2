/**
 * The typed calls to the backend, one module per resource. Components import from here, never from
 * `../http` directly: the page asks a service, the service asks the client. (The older calls are still
 * in `src/api.ts`; they move here as each area is worked on.)
 */
import { http } from '../http'
import { createInvitationsApi } from './invitations.ts'

export const invitationsApi = createInvitationsApi(http)

export type { AcceptedInvite, InvitedPerson, InviteResult, StaffRole } from './invitations.ts'
