import { useState } from 'react'
import Button from '../../../../component/Button'
import EmptyState from '../../../../component/EmptyState'
import { ErrorState, LoadingState, SuccessNotice } from '../../../../component/feedback/StateViews'
import Pill from '../../../../component/Pill'
import { formatDate } from '../../../../format'
import { useResource } from '../../../../hooks/useResource'
import { staffApi } from '../../../../services/staffApi'
import Section from '../Section'
import FocusEditor from './FocusEditor'
import type { SectionProps } from './types'

/**
 * A paralegal's focus areas (`GET /staff/{id}/focus-areas`: allowed for the person themselves and for
 * anyone with view_staff or manage_paralegal_focus), with "Change" for those who may replace them.
 */
export default function FocusSection({ member, abilities, onChanged }: SectionProps) {
  const { data, error, loading, reload } = useResource(`staff-focus:${member.id}`, (signal) => staffApi.focusAreas(member.id, signal))
  const [editing, setEditing] = useState(false)
  const [done, setDone] = useState(false)

  let body
  if (!data && loading) {
    body = <LoadingState label="Loading focus areas…" />
  } else if (!data) {
    body = <ErrorState message={error ?? 'Focus areas could not be loaded.'} onRetry={reload} />
  } else if (editing) {
    body = (
      <FocusEditor
        member={member}
        current={data}
        onCancel={() => setEditing(false)}
        onSaved={() => {
          setEditing(false)
          setDone(true)
          reload()
          onChanged()
        }}
      />
    )
  } else if (data.length === 0) {
    body = (
      <EmptyState className="p-5! text-sm">
        {abilities.changeFocus ? `${member.fullName} has no focus areas yet. Use “Change focus areas” to give them some.` : 'No focus areas yet.'}
      </EmptyState>
    )
  } else {
    body = (
      <ul className="space-y-2.5">
        {data.map((area) => (
          <li key={area.id} className="rounded-[12px] border border-line p-3">
            <div className="flex flex-wrap items-center gap-2">
              <b className="break-words">{area.name}</b>
              {!area.active && <Pill tone="w">Retired</Pill>}
            </div>
            {area.description && <p className="mt-0.5 text-sm break-words text-mute">{area.description}</p>}
            {area.assignedAt && <p className="mt-0.5 text-xs text-mute">Since {formatDate(area.assignedAt)}</p>}
          </li>
        ))}
      </ul>
    )
  }

  return (
    <Section
      id="focus"
      title="Focus areas"
      description="The categories of cases this paralegal covers."
      actions={
        abilities.changeFocus && data && !editing ? (
          <Button
            onClick={() => {
              setDone(false)
              setEditing(true)
            }}
          >
            Change focus areas
          </Button>
        ) : undefined
      }
    >
      {done && !editing && (
        <div className="mb-3">
          <SuccessNotice>Focus areas updated.</SuccessNotice>
        </div>
      )}
      {body}
    </Section>
  )
}
