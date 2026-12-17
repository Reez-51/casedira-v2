import Pill from '../../../component/Pill'
import { acceptBlocker, allowedSubmissionMoves, checkSubmissionStage } from '../../../forms/submissions'
import type { Submission, SubmissionUpdate } from '../../../services/submissions'
import { submissionsApi } from '../../../services/submissionsApi'
import { CONFLICT_CHECK_LABELS, SUBMISSION_STATUS_LABELS, conflictTone, labelOf, submissionStatusTone } from '../inbox/display'
import NotesForm from '../inbox/NotesForm'
import { Section } from '../inbox/Section'
import StageForm, { type StageOption } from '../inbox/StageForm'
import ConflictCheckForm from './ConflictCheckForm'

/**
 * The triage forms of one submission (`PATCH /submissions/{id}`, which needs manage_case_submissions):
 * the stage, the conflict check, and the two texts. Each sends only what it changed. `busy` is true while
 * the page is loading the new version, so nobody changes a stage that is already out of date.
 */
export default function SubmissionTriage({
  submission: s,
  busy,
  onChanged,
}: {
  submission: Submission
  busy: boolean
  /** Said once the server accepted a change; the page reloads the submission. */
  onChanged: (message: string) => void
}) {
  const save = (body: SubmissionUpdate) => submissionsApi.update(s.id, body)

  const blocker = acceptBlocker(s.conflict_check)
  const options: StageOption[] = allowedSubmissionMoves(s.status).map((value) => ({
    value,
    label: labelOf(SUBMISSION_STATUS_LABELS, value),
    blockedBy: value === 'accepted' && blocker ? 'the conflict check must be Clear first' : undefined,
  }))

  // After a change the server sends a new version; keying on what the forms start from gives each form
  // a fresh start (and drops what was typed before) instead of showing an old draft.
  const stageKey = `${s.status}|${s.conflict_check}|${s.decline_reason ?? ''}`
  const notesKey = `${s.review_notes ?? ''}|${s.public_message ?? ''}`

  return (
    <>
      <Section id="sec-stage" title="Stage">
        <p className="mb-3 flex flex-wrap items-center gap-2 text-sm">
          Now: <Pill tone={submissionStatusTone(s.status)}>{labelOf(SUBMISSION_STATUS_LABELS, s.status)}</Pill>
        </p>
        <StageForm
          key={stageKey}
          id="triage-stage"
          options={options}
          reasonStatuses={['declined']}
          reasonField="decline_reason"
          reasonLabel="Why is it being declined?"
          reasonHint="Internal: kept in the history, never shown to the submitter. Write a message for them in the notes below."
          noMoves={s.status === 'converted' ? 'This submission has been turned into a case, so its stage no longer changes.' : 'No stage change is possible from here.'}
          check={(input) => checkSubmissionStage(s, { status: input.status, declineReason: input.reason })}
          save={save}
          onSaved={(status) => onChanged(`Moved to ${labelOf(SUBMISSION_STATUS_LABELS, status).toLowerCase()}.`)}
          disabled={busy}
        />
      </Section>

      {s.status !== 'converted' && (
        <Section id="sec-conflict" title="Conflict check">
          <p className="mb-3 flex flex-wrap items-center gap-2 text-sm">
            Now: <Pill tone={conflictTone(s.conflict_check)}>{labelOf(CONFLICT_CHECK_LABELS, s.conflict_check)}</Pill>
          </p>
          {s.other_parties && (
            <p className="mb-3 text-sm break-words whitespace-pre-wrap">
              <span className="text-mute">Names on the other side: </span>
              {s.other_parties}
            </p>
          )}
          <ConflictCheckForm
            key={s.conflict_check}
            current={s}
            save={save}
            onSaved={(value) => onChanged(`Conflict check recorded as ${labelOf(CONFLICT_CHECK_LABELS, value).toLowerCase()}.`)}
            disabled={busy}
          />
        </Section>
      )}

      <Section id="sec-notes" title="Notes and message">
        <NotesForm
          key={notesKey}
          id="triage"
          who="submitter"
          what="submission"
          current={s}
          save={save}
          onSaved={() => onChanged('Notes saved.')}
          disabled={busy}
        />
      </Section>
    </>
  )
}
