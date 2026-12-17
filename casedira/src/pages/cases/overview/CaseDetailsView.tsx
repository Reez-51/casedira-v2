import { Link } from 'react-router-dom'
import { formatDate, formatDateTime } from '../../../format'
import { CASE_OUTCOMES, CASE_STATUSES, CLIENT_TYPES, CONTACT_METHODS, labelOf } from '../../../forms/case'
import { submissionUrl } from '../../../routes'
import type { CaseRecord } from '../../../services/casesApi'
import { personLabel } from '../caseEvents'
import { placeText } from '../caseCountry'
import { CaseDetail, CaseDetailGroup } from './CaseDetail'
import CaseSensitiveText from './CaseSensitiveText'

const yesNo = (value: boolean) => (value ? 'Yes' : 'No')

/** A phone number the browser can dial: only the characters of a real E.164 number become a link. */
const DIALABLE = /^\+\d{6,15}$/
/** An address that cannot carry anything else into a link (no `?cc=`, no `#`, no `/`): plain local part, plain host. */
const MAILABLE = /^[A-Za-z0-9._+-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+$/

/** The case as read-only facts, in groups. Everything the API returns about the case itself (not its history or parties). */
export default function CaseDetailsView({
  caseRecord: c,
  maySeeSubmission,
}: {
  caseRecord: CaseRecord
  /** The person may open `/submissions/:id` (`view_case_submissions` or `manage_case_submissions`). */
  maySeeSubmission: boolean
}) {
  const closed = c.status === 'closed' || c.closed_at !== null
  const phone = c.client_phone
  const email = c.client_email

  return (
    <div className="space-y-5">
      <CaseDetailGroup id="case-group-case" title="The case">
        <CaseDetail label="What happened" wide multiline>
          {c.description}
        </CaseDetail>
        <CaseDetail label="Reference">{c.reference}</CaseDetail>
        <CaseDetail label="Stage">
          {labelOf(CASE_STATUSES, c.status) + (c.outcome ? `: ${labelOf(CASE_OUTCOMES, c.outcome)}` : '')}
        </CaseDetail>
        <CaseDetail label="Focus area">
          {c.focus_area ? `${c.focus_area.name}${c.focus_area.active ? '' : ' (retired)'}` : null}
        </CaseDetail>
        <CaseDetail label="Deadline">{c.deadline_date ? formatDate(c.deadline_date) : null}</CaseDetail>
        <CaseDetail label="Opened">{[formatDateTime(c.created_at), c.created_by && `by ${personLabel(c.created_by)}`].filter(Boolean).join(' ')}</CaseDetail>
        <CaseDetail label="Last changed">{formatDateTime(c.updated_at)}</CaseDetail>
        {c.source_submission && (
          <CaseDetail label="Made from the submission">
            {maySeeSubmission ? (
              <Link to={submissionUrl(c.source_submission.id)} className="text-brand underline">
                {c.source_submission.reference ?? 'Open the submission'}
              </Link>
            ) : (
              (c.source_submission.reference ?? 'A submission you may not see')
            )}
          </CaseDetail>
        )}
        <CaseDetail label="Other parties on the record">
          {c.party_count === 0 ? 'None yet' : `${c.party_count} (see the Parties tab)`}
        </CaseDetail>
        {closed && (
          <>
            <CaseDetail label="Closed">
              {[c.closed_at && formatDateTime(c.closed_at), c.closed_by && `by ${personLabel(c.closed_by)}`].filter(Boolean).join(' ')}
            </CaseDetail>
            <CaseDetail label="Closing notes" wide multiline>
              {c.closing_notes}
            </CaseDetail>
          </>
        )}
      </CaseDetailGroup>

      <CaseDetailGroup id="case-group-client" title="The client">
        <CaseDetail label="Name">{c.client_name}</CaseDetail>
        <CaseDetail label="Who the client is">{labelOf(CLIENT_TYPES, c.client_type)}</CaseDetail>
        {(c.organization_name || c.client_type === 'organization' || c.client_type === 'community_or_group') && (
          <CaseDetail label="Group or organisation">{c.organization_name}</CaseDetail>
        )}
        <CaseDetail label="Email">
          {email && MAILABLE.test(email) ? (
            <a href={`mailto:${email}`} className="text-brand underline">
              {email}
            </a>
          ) : (
            email
          )}
        </CaseDetail>
        <CaseDetail label="Phone">
          {phone && DIALABLE.test(phone) ? (
            <a href={`tel:${phone}`} className="text-brand underline">
              {phone}
            </a>
          ) : (
            phone
          )}
        </CaseDetail>
        <CaseDetail label="Best way to reach them">{labelOf(CONTACT_METHODS, c.preferred_contact_method)}</CaseDetail>
        <CaseDetail label="Language">{c.preferred_language}</CaseDetail>
        <CaseDetail label="Leaving messages" wide>
          {c.safe_to_leave_message ? (
            'It is safe to leave a message.'
          ) : (
            <span className="inline-block rounded-[10px] bg-bad-soft px-2.5 py-1 font-semibold text-bad">
              Do not leave messages: other people may see the phone or read them.
            </span>
          )}
        </CaseDetail>
        <CaseDetail label="Lives in">{placeText(c.client_city, c.client_state, c.client_country)}</CaseDetail>
      </CaseDetailGroup>

      <CaseDetailGroup id="case-group-incident" title="The incident">
        <CaseDetail label="When it happened">{c.incident_date ? formatDate(c.incident_date) : null}</CaseDetail>
        <CaseDetail label="Still going on">{yesNo(c.incident_ongoing)}</CaseDetail>
        <CaseDetail label="Where it happened">{placeText(c.incident_city, c.incident_state, c.incident_country)}</CaseDetail>
        <CaseDetail label="Already in court">{yesNo(c.already_in_court)}</CaseDetail>
        <CaseDetail label="People affected">{c.people_affected === null ? null : c.people_affected.toLocaleString('en')}</CaseDetail>
        <CaseDetail label="Other people or organisations involved" wide multiline>
          {c.other_parties}
        </CaseDetail>
        <CaseDetail label="What has been done already" wide>
          <CaseSensitiveText label="what has been done" text={c.prior_actions} />
        </CaseDetail>
        <CaseDetail label="What the client wants" wide multiline>
          {c.desired_outcome}
        </CaseDetail>
      </CaseDetailGroup>

      <CaseDetailGroup id="case-group-urgency" title="Urgency and safety">
        <CaseDetail label="Urgent">{yesNo(c.is_urgent)}</CaseDetail>
        <CaseDetail label="Why it is urgent" multiline>
          {c.is_urgent || c.urgency_reason ? c.urgency_reason : 'Not urgent'}
        </CaseDetail>
        <CaseDetail label="Safety concern">{yesNo(c.safety_concern)}</CaseDetail>
        <CaseDetail label="Safety details" wide>
          {c.safety_concern || c.safety_details ? (
            <CaseSensitiveText label="the safety details" text={c.safety_details} />
          ) : (
            'No safety concern recorded'
          )}
        </CaseDetail>
      </CaseDetailGroup>
    </div>
  )
}
