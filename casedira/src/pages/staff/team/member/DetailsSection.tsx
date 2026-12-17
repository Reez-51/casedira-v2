import { useState } from 'react'
import Button from '../../../../component/Button'
import { SuccessNotice } from '../../../../component/feedback/StateViews'
import Pill from '../../../../component/Pill'
import { formatDateTime } from '../../../../format'
import { roleLabel } from '../../../../forms/staff'
import Section from '../Section'
import StatusPills from '../StatusPills'
import DetailRow from './DetailRow'
import ProfileForm from './ProfileForm'
import type { SectionProps } from './types'

/** The person as `GET /staff/{id}` reports them, with "Edit" for those who may change the name or title. */
export default function DetailsSection({ member, abilities, onChanged }: SectionProps) {
  const [editing, setEditing] = useState(false)
  const [saved, setSaved] = useState(false)

  return (
    <Section
      id="details"
      title="Details"
      actions={
        abilities.editProfile && !editing ? (
          <Button
            onClick={() => {
              setSaved(false)
              setEditing(true)
            }}
          >
            Edit name and title
          </Button>
        ) : undefined
      }
    >
      {saved && !editing && (
        <div className="mb-3">
          <SuccessNotice>Saved.</SuccessNotice>
        </div>
      )}

      {editing ? (
        <ProfileForm
          member={member}
          onCancel={() => setEditing(false)}
          onSaved={(next) => {
            setEditing(false)
            setSaved(true)
            onChanged(next)
          }}
        />
      ) : (
        <dl>
          <DetailRow label="Name">{member.fullName}</DetailRow>
          <DetailRow label="Email">
            <span className="break-all">{member.email || '—'}</span>
          </DetailRow>
          <DetailRow label="Role">{roleLabel(member.role)}</DetailRow>
          <DetailRow label="Title">{member.title ?? <span className="text-mute">None</span>}</DetailRow>
          <DetailRow label="Status">
            <span className="inline-flex flex-wrap items-center gap-1.5">
              <StatusPills member={member} />
              {member.isDirector && <Pill>Director</Pill>}
            </span>
          </DetailRow>
          <DetailRow label="Last sign-in">
            {member.lastSignInAt ? formatDateTime(member.lastSignInAt) : <span className="text-mute">{member.activated === false ? 'Not yet: invited' : 'Never'}</span>}
          </DetailRow>
          <DetailRow label="Added">{formatDateTime(member.createdAt)}</DetailRow>
        </dl>
      )}
    </Section>
  )
}
