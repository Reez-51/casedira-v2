import { Link } from 'react-router-dom'
import Pill from '../../../component/Pill'
import { formatDate, formatDateTime } from '../../../format'
import { caseUrl } from '../../../routes'
import type { Submission } from '../../../services/submissions'
import { submissionsApi } from '../../../services/submissionsApi'
import {
  CONFLICT_CHECK_LABELS,
  CONTACT_METHOD_LABELS,
  RELATIONSHIP_LABELS,
  SUBMISSION_STATUS_LABELS,
  SUBMITTER_TYPE_LABELS,
  conflictTone,
  countryName,
  labelOf,
  languageName,
  placeText,
  submissionHistory,
  submissionStatusTone,
  whoText,
  yesNo,
} from '../inbox/display'
import FileList from '../inbox/FileList'
import HistoryList from '../inbox/HistoryList'
import { Facts, Longtext, Passage, Section } from '../inbox/Section'

/**
 * Everything the server knows about one submission, read-only, grouped for a reviewer: first what makes
 * it urgent, then the matter, the person, the files, the history and the consent they gave. All of it
 * is text from a person: it is shown as text, never as markup.
 */
export default function SubmissionDetails({ submission: s, showReview }: { submission: Submission; showReview: boolean }) {
  const reviewed = s.reviewed_at ? `${formatDateTime(s.reviewed_at)}, by ${whoText(s.reviewed_by, 'the system')}` : 'Not reviewed yet'

  return (
    <>
      {(s.safety_concern || s.safety_details) && (
        <Section id="sub-safety" title="Safety" tone="alert">
          {s.safety_concern ? (
            <p className="text-sm font-semibold">The person said there is a safety concern. Deal with this one first.</p>
          ) : (
            <p className="text-sm font-semibold">The person wrote about their safety.</p>
          )}
          {s.safety_details ? (
            <div className="mt-3">
              <h3 className="mb-1 text-sm font-semibold">What they wrote (sensitive)</h3>
              <Longtext>{s.safety_details}</Longtext>
            </div>
          ) : (
            <p className="mt-2 text-sm">They gave no details.</p>
          )}
        </Section>
      )}

      <Section id="sub-glance" title="At a glance">
        <Facts
          items={[
            { label: 'Stage', value: <Pill tone={submissionStatusTone(s.status)}>{labelOf(SUBMISSION_STATUS_LABELS, s.status)}</Pill> },
            { label: 'Conflict check', value: <Pill tone={conflictTone(s.conflict_check)}>{labelOf(CONFLICT_CHECK_LABELS, s.conflict_check)}</Pill> },
            {
              label: 'Flags',
              value:
                s.is_urgent || s.safety_concern ? (
                  <span className="flex flex-wrap gap-1.5">
                    {s.safety_concern && <Pill tone="b">Safety concern</Pill>}
                    {s.is_urgent && <Pill tone="b">Urgent</Pill>}
                  </span>
                ) : (
                  'None'
                ),
            },
            { label: 'Deadline', value: formatDate(s.deadline_date) },
            { label: 'Focus area', value: s.focus_area ? s.focus_area.name + (s.focus_area.active ? '' : ' (retired)') : 'Not sure yet: staff decide' },
            { label: 'Received', value: formatDateTime(s.created_at) },
            { label: 'Last updated', value: formatDateTime(s.updated_at) },
            { label: 'Reviewed', value: reviewed },
            {
              label: 'Case',
              value: s.case ? (
                <Link to={caseUrl(s.case.id)} className="font-medium text-brand underline-offset-2 hover:underline">
                  {s.case.reference || 'Open the case'}
                </Link>
              ) : s.status === 'converted' ? (
                'Turned into a case that you may not have access to'
              ) : null,
              hideWhenEmpty: true,
            },
          ]}
        />
      </Section>

      <Section id="sub-matter" title="What happened">
        <Longtext>{s.description || 'No description was given.'}</Longtext>
        <div className="mt-4">
          <Facts
            items={[
              { label: 'When it happened', value: formatDate(s.incident_date) },
              { label: 'Still going on', value: yesNo(s.incident_ongoing) },
              { label: 'Where it happened', value: placeText(s.incident_city, s.incident_state, countryName(s.incident_country)) },
              { label: 'Already in court', value: yesNo(s.already_in_court) },
              { label: 'People affected', value: s.people_affected === null ? null : String(s.people_affected) },
            ]}
          />
        </div>
        <div className="mt-4 space-y-4">
          <Passage label="Names on the other side (use them for the conflict check)" text={s.other_parties} />
          <Passage label="Why it is urgent" text={s.urgency_reason} />
          <Passage label="What has been done already (police, a lawyer, the court)" text={s.prior_actions} />
          <Passage label="What they hope for" text={s.desired_outcome} />
        </div>
      </Section>

      <Section id="sub-person" title="The person asking for help">
        <Facts
          items={[
            { label: 'Name', value: s.submitter_name },
            { label: 'Organisation', value: s.organization_name, hideWhenEmpty: true },
            { label: 'Asking', value: labelOf(SUBMITTER_TYPE_LABELS, s.submitter_type) },
            { label: 'Relationship to the matter', value: labelOf(RELATIONSHIP_LABELS, s.relationship_to_matter) },
            { label: 'Email', value: s.submitter_email },
            { label: 'Phone', value: s.submitter_phone },
            { label: 'Prefers to be contacted by', value: labelOf(CONTACT_METHOD_LABELS, s.preferred_contact_method) },
            { label: 'Language', value: languageName(s.preferred_language) },
            { label: 'Lives in', value: placeText(s.submitter_city, s.submitter_state, countryName(s.submitter_country)) },
          ]}
        />
        {!s.safe_to_leave_message && (
          <p className="mt-3 rounded-[10px] border border-bad/40 bg-bad-soft px-3 py-2 text-sm font-semibold">
            Do not leave a message: other people may see their phone.
          </p>
        )}
        {s.safe_to_leave_message && <p className="mt-3 text-sm text-mute">It is safe to leave a message.</p>}
      </Section>

      {showReview && (
        <Section id="sub-review" title="Review so far">
          <Passage label="Internal notes" text={s.review_notes} />
          <Passage label="Why it was declined (internal)" text={s.decline_reason} />
          <Passage label="Message the submitter can read" text={s.public_message} />
          {!s.review_notes && !s.decline_reason && !s.public_message && <p className="text-sm text-mute">No notes or message yet.</p>}
        </Section>
      )}
      {!showReview && s.decline_reason && (
        <Section id="sub-review" title="Why it was declined">
          <Longtext>{s.decline_reason}</Longtext>
          <p className="mt-2 text-xs text-mute">Internal: the submitter never sees this.</p>
        </Section>
      )}

      <Section id="sub-files" title={`Files (${s.files.length})`}>
        <FileList
          emptyText="The person attached no files."
          getLink={(fileId) => submissionsApi.fileLink(s.id, fileId)}
          files={s.files.map((f) => ({
            id: f.id,
            name: f.original_name,
            kind: f.kind,
            mime: f.mime_type,
            size: f.size_bytes,
            seconds: f.duration_seconds,
            addedAt: f.created_at,
          }))}
        />
      </Section>

      <Section id="sub-history" title="History">
        <HistoryList entries={submissionHistory(s.events)} />
      </Section>

      <Section id="sub-consent" title="What they agreed to">
        <Facts
          items={[
            { label: 'Privacy notice version', value: s.consent_version },
            { label: 'Agreed on', value: formatDateTime(s.consent_privacy_at) },
            { label: 'Acknowledged there is no attorney-client relationship', value: yesNo(s.acknowledged_no_attorney_client) },
            { label: 'Agreed to be contacted', value: yesNo(s.consent_to_contact) },
          ]}
        />
      </Section>
    </>
  )
}
