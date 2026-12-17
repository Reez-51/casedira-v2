import Pill from '../../../component/Pill'
import { REASON_STATUSES, allowedApplicationMoves, checkApplicationStage } from '../../../forms/applications'
import type { Application, ApplicationUpdate } from '../../../services/applications'
import { applicationsApi } from '../../../services/applicationsApi'
import { APPLICATION_STATUS_LABELS, applicationStatusTone, labelOf } from '../inbox/display'
import NotesForm from '../inbox/NotesForm'
import { Section } from '../inbox/Section'
import StageForm, { type StageOption } from '../inbox/StageForm'

/**
 * The review forms of one application (`PATCH /applications/{id}`, which needs manage_paralegal_applications):
 * the stage, and the two texts. Each sends only what it changed. `busy` is true while the page is loading
 * the new version, so nobody changes a stage that is already out of date.
 */
export default function ApplicationReview({
  application: a,
  busy,
  onChanged,
}: {
  application: Application
  busy: boolean
  /** Said once the server accepted a change; the page reloads the application. */
  onChanged: (message: string) => void
}) {
  const save = (body: ApplicationUpdate) => applicationsApi.update(a.id, body)
  const invited = !!a.invited_profile_id || !!a.invited_at

  const options: StageOption[] = allowedApplicationMoves(a.status, invited).map((value) => ({
    value,
    label: labelOf(APPLICATION_STATUS_LABELS, value),
  }))

  const noMoves =
    a.status === 'withdrawn'
      ? 'A withdrawn application is final: its stage cannot change.'
      : a.status === 'accepted' && invited
        ? 'The applicant has been invited, so the stage can no longer change.'
        : 'No stage change is possible from here.'

  // After a change the server sends a new version; keying on what the forms start from gives each form
  // a fresh start (and drops what was typed before) instead of showing an old draft.
  const stageKey = `${a.status}|${invited}|${a.status_reason ?? ''}`
  const notesKey = `${a.review_notes ?? ''}|${a.public_message ?? ''}`

  return (
    <>
      <Section id="sec-stage" title="Stage">
        <p className="mb-3 flex flex-wrap items-center gap-2 text-sm">
          Now: <Pill tone={applicationStatusTone(a.status)}>{labelOf(APPLICATION_STATUS_LABELS, a.status)}</Pill>
        </p>
        <StageForm
          key={stageKey}
          id="review-stage"
          options={options}
          reasonStatuses={REASON_STATUSES}
          reasonField="status_reason"
          reasonLabel="Why is it being rejected or withdrawn?"
          reasonHint="Internal: kept in the history, never shown to the applicant. Write a message for them in the notes below."
          noMoves={noMoves}
          check={(input) => checkApplicationStage({ status: a.status, status_reason: a.status_reason, invited }, input)}
          save={save}
          onSaved={(status) => onChanged(`Moved to ${labelOf(APPLICATION_STATUS_LABELS, status).toLowerCase()}.`)}
          disabled={busy}
        />
        <p className="mt-3 text-xs text-mute">Accepting does not create a login. Once it is accepted, invite the person in a separate step.</p>
      </Section>

      <Section id="sec-notes" title="Notes and message">
        <NotesForm
          key={notesKey}
          id="review"
          who="applicant"
          what="application"
          current={a}
          save={save}
          onSaved={() => onChanged('Notes saved.')}
          disabled={busy}
        />
      </Section>
    </>
  )
}
