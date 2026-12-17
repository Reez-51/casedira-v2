import { useState } from 'react'
import Avatar from '../../../component/Avatar'
import Button from '../../../component/Button'
import EmptyState from '../../../component/EmptyState'
import Pill from '../../../component/Pill'
import type { CaseRecord } from '../../../services/casesApi'
import { initials } from '../../../utils'
import { personLabel } from '../caseEvents'
import CaseAssignmentEditor from './CaseAssignmentEditor'

/**
 * Who works on the case (the lead first, as the API lists them), and, for a person with `assign_cases`,
 * the form that changes it (`PUT /cases/{id}/assignments`).
 */
export default function CaseAssignmentsPanel({
  caseRecord,
  canAssign,
  canListStaff,
  myId,
  seesOnlyAssigned,
  onSaved,
}: {
  caseRecord: CaseRecord
  canAssign: boolean
  canListStaff: boolean
  myId: string | null
  /** The person lacks `view_all_cases`: the cases they see are their focus areas' and the ones they are assigned to. */
  seesOnlyAssigned: boolean
  onSaved: (message: string) => void
}) {
  const [editing, setEditing] = useState(false)

  return (
    <section aria-labelledby="case-people" className="rounded-[16px] border border-line bg-surface p-5 phone:p-4">
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <h2 id="case-people" className="text-[20px]">
          Who works on this case
        </h2>
        {canAssign && !editing && (
          <Button className="ml-auto phone:ml-0" onClick={() => setEditing(true)}>
            Change who works on it
          </Button>
        )}
      </div>

      {editing ? (
        <CaseAssignmentEditor
          caseRecord={caseRecord}
          canListStaff={canListStaff}
          loseAccessWarning={seesOnlyAssigned && myId ? { myId } : null}
          onSaved={(message) => {
            setEditing(false)
            onSaved(message)
          }}
          onCancel={() => setEditing(false)}
        />
      ) : caseRecord.assignees.length === 0 ? (
        <EmptyState>
          <p>Nobody is assigned to this case yet.</p>
          <p className="mt-1 text-sm">
            {canAssign
              ? 'Choose a lead and, if needed, supporting paralegals.'
              : 'A person who can assign cases chooses who works on it.'}
          </p>
        </EmptyState>
      ) : (
        <ul className="space-y-3">
          {caseRecord.assignees.map((person) => {
            const name = personLabel(person)
            return (
              <li key={person.id} className="flex min-w-0 items-center gap-3">
                <Avatar size="md">{initials(name)}</Avatar>
                <span className="min-w-0 break-words">{name}</span>
                <Pill tone={person.role === 'lead' ? 'ok' : ''}>{person.role === 'lead' ? 'Lead' : 'Support'}</Pill>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
