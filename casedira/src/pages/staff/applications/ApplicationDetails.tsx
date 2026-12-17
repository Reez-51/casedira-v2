import { Link } from 'react-router-dom'
import Pill from '../../../component/Pill'
import { formatDate, formatDateTime } from '../../../format'
import { staffUrl } from '../../../routes'
import type { Application } from '../../../services/applications'
import { applicationsApi } from '../../../services/applicationsApi'
import {
  APPLICATION_STATUS_LABELS,
  AVAILABILITY_LABELS,
  EDUCATION_LABELS,
  QUALIFICATION_LABELS,
  applicationHistory,
  applicationStatusTone,
  countryName,
  labelOf,
  languageName,
  placeText,
  whoText,
} from '../inbox/display'
import FileList from '../inbox/FileList'
import HistoryList from '../inbox/HistoryList'
import { Facts, Longtext, Passage, Section } from '../inbox/Section'

/**
 * Everything the server knows about one application, read-only: the applicant, their qualifications,
 * what they disclosed about a conflict of interest, both referees, the files and the history. All of it
 * is text from a person: it is shown as text, never as markup.
 */
export default function ApplicationDetails({
  application: a,
  showReview,
  linkToStaff,
}: {
  application: Application
  /** Show the internal notes and the applicant's message here (when the review forms that hold them are not on the page). */
  showReview: boolean
  /** The signed-in person may open staff profiles (view_staff), so the new account can be linked. */
  linkToStaff: boolean
}) {
  const reviewed = a.reviewed_at ? `${formatDateTime(a.reviewed_at)}, by ${whoText(a.reviewed_by, 'the system')}` : 'Not reviewed yet'
  const invited = !!a.invited_profile_id || !!a.invited_at

  return (
    <>
      <Section id="app-glance" title="At a glance">
        <Facts
          items={[
            {
              label: 'Stage',
              value: (
                <span className="flex flex-wrap gap-1.5">
                  <Pill tone={applicationStatusTone(a.status)}>{labelOf(APPLICATION_STATUS_LABELS, a.status)}</Pill>
                  {invited && <Pill tone="ok">Invited</Pill>}
                </span>
              ),
            },
            { label: 'Received', value: formatDateTime(a.created_at) },
            { label: 'Last updated', value: formatDateTime(a.updated_at) },
            { label: 'Reviewed', value: reviewed },
            { label: 'Invited on', value: a.invited_at ? formatDateTime(a.invited_at) : null, hideWhenEmpty: true },
            {
              label: 'Paralegal account',
              value: a.invited_profile_id ? (
                linkToStaff ? (
                  <Link to={staffUrl(a.invited_profile_id)} className="font-medium text-brand underline-offset-2 hover:underline">
                    Open the account
                  </Link>
                ) : (
                  'Created'
                )
              ) : null,
              hideWhenEmpty: true,
            },
            {
              label: 'Focus areas',
              value: a.focus_areas.length > 0 ? a.focus_areas.map((f) => f.name + (f.active ? '' : ' (retired)')).join(', ') : 'None chosen',
            },
          ]}
        />
      </Section>

      <Section id="app-person" title="The applicant">
        <Facts
          items={[
            { label: 'Name', value: a.full_name },
            { label: 'Email', value: a.email },
            { label: 'Phone', value: a.phone },
            { label: 'Lives in', value: placeText(a.city, a.state, countryName(a.country)) },
            { label: 'Languages', value: a.languages.length > 0 ? a.languages.map(languageName).join(', ') : null },
            { label: 'Availability', value: labelOf(AVAILABILITY_LABELS, a.availability) },
            { label: 'Available from', value: formatDate(a.available_from) },
          ]}
        />
      </Section>

      <Section id="app-qualifications" title="Qualifications and experience">
        <Facts
          items={[
            { label: 'Legal qualification', value: labelOf(QUALIFICATION_LABELS, a.legal_qualification) },
            { label: 'Years of experience', value: String(a.years_of_experience) },
            { label: 'Credentials', value: a.legal_credentials, hideWhenEmpty: true },
            { label: 'Education', value: labelOf(EDUCATION_LABELS, a.education_level) },
            { label: 'Field of study', value: a.education_field, hideWhenEmpty: true },
            { label: 'Institution', value: a.education_institution },
            { label: 'Year', value: a.education_year ? String(a.education_year) : null },
          ]}
        />
        <div className="mt-4">
          <Passage label="Experience" text={a.experience_summary} />
        </div>
      </Section>

      <Section id="app-conflict" title="Possible conflict of interest" tone={a.conflict_details ? 'notice' : 'plain'}>
        {a.conflict_details ? (
          <>
            <p className="mb-2 text-xs text-mute">What the applicant disclosed:</p>
            <Longtext>{a.conflict_details}</Longtext>
          </>
        ) : (
          <p className="text-sm text-mute">The applicant disclosed nothing.</p>
        )}
      </Section>

      <Section id="app-referees" title={`Referees (${a.referees.length})`}>
        {a.referees.length === 0 ? (
          <p className="text-sm text-mute">No referees were given.</p>
        ) : (
          <ul className="space-y-4">
            {a.referees.map((r) => (
              <li key={r.position} className="min-w-0">
                <h3 className="mb-1.5 text-sm font-semibold">Referee {r.position}</h3>
                <Facts
                  items={[
                    { label: 'Name', value: r.full_name },
                    { label: 'Relationship', value: r.relationship },
                    { label: 'Organisation', value: r.organization, hideWhenEmpty: true },
                    { label: 'Email', value: r.email },
                    { label: 'Phone', value: r.phone, hideWhenEmpty: true },
                  ]}
                />
              </li>
            ))}
          </ul>
        )}
        <p className="mt-3 text-xs text-mute">Referees are only stored: nobody contacts them automatically.</p>
      </Section>

      {showReview ? (
        <Section id="app-review" title="Review so far">
          <Passage label="Internal notes" text={a.review_notes} />
          <Passage label="Why it was rejected or withdrawn (internal)" text={a.status_reason} />
          <Passage label="Message the applicant can read" text={a.public_message} />
          {!a.review_notes && !a.status_reason && !a.public_message && <p className="text-sm text-mute">No notes or message yet.</p>}
        </Section>
      ) : (
        a.status_reason && (
          <Section id="app-review" title="Why it was rejected or withdrawn">
            <Longtext>{a.status_reason}</Longtext>
            <p className="mt-2 text-xs text-mute">Internal: the applicant never sees this.</p>
          </Section>
        )
      )}

      <Section id="app-files" title={`Files (${a.files.length})`}>
        <FileList
          emptyText="The applicant attached no files."
          getLink={(fileId) => applicationsApi.fileLink(a.id, fileId)}
          files={a.files.map((f) => ({
            id: f.id,
            name: f.original_name,
            kind: f.kind,
            mime: f.mime_type,
            size: f.size_bytes,
            addedAt: f.created_at,
          }))}
        />
      </Section>

      <Section id="app-history" title="History">
        <HistoryList entries={applicationHistory(a.events)} />
      </Section>

      <Section id="app-consent" title="What they agreed to">
        <Facts
          items={[
            { label: 'Privacy notice version', value: a.consent_version },
            { label: 'Agreed on', value: formatDateTime(a.consent_privacy_at) },
          ]}
        />
      </Section>
    </>
  )
}
