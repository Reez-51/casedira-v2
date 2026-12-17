import { useState } from 'react'
import Button from '../../../../component/Button'
import { SuccessNotice } from '../../../../component/feedback/StateViews'
import { useApp } from '../../../../state/AppContext'
import Section from '../Section'
import PermissionEditor from './PermissionEditor'
import PermissionList from './PermissionList'
import type { SectionProps } from './types'

/**
 * What the person may do (their `permissions`, never their role or title). Read-only for everyone,
 * with "Change permissions" for those who may (view_staff plus manage_supervisors; never for yourself
 * or the Director). On your own page it shows the permissions of YOUR session.
 */
export default function PermissionsSection({ member, abilities, onChanged }: SectionProps) {
  const { user } = useApp()
  const [editing, setEditing] = useState(false)
  const [done, setDone] = useState('')

  const own = abilities.isSelf && user ? user.permissions : member.permissions
  const viewerPermissions = user?.permissions ?? {}

  return (
    <Section
      id="permissions"
      title={abilities.isSelf ? 'Your permissions' : 'Permissions'}
      description={
        abilities.isSelf
          ? 'What you may do. These come from your permissions, not from your title. Only a supervisor with the right to do so can change them.'
          : 'What they may do comes from these permissions, never from their role or title.'
      }
      actions={
        abilities.changePermissions && !editing ? (
          <Button
            onClick={() => {
              setDone('')
              setEditing(true)
            }}
          >
            Change permissions
          </Button>
        ) : undefined
      }
    >
      {done && !editing && (
        <div className="mb-3">
          <SuccessNotice>{done}</SuccessNotice>
        </div>
      )}
      {editing ? (
        <PermissionEditor
          member={member}
          viewerPermissions={viewerPermissions}
          onCancel={() => setEditing(false)}
          onSaved={(next) => {
            setEditing(false)
            setDone('Permissions updated. They take effect on their next request.')
            onChanged(next)
          }}
        />
      ) : (
        <PermissionList granted={own} />
      )}
    </Section>
  )
}
