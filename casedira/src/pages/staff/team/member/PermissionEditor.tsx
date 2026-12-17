import { useState } from 'react'
import Button from '../../../../component/Button'
import {
  PERMISSION_GROUPS,
  SENSITIVE_PERMISSIONS,
  SUPERVISOR_PRESETS,
  diffPermissions,
  mayGrant,
  permissionDraft,
  permissionName,
  permissionsBody,
  type PermissionDraft,
  type SupervisorPreset,
} from '../../../../forms/staff'
import { useAction } from '../../../../hooks/useAction'
import { PERMISSIONS, type Permission } from '../../../../permissions'
import type { PermissionsChange, StaffMember } from '../../../../services/staff'
import { staffApi } from '../../../../services/staffApi'
import ConfirmPanel from '../ConfirmPanel'

/**
 * `PATCH /staff/{id}/permissions`. The checklist is sent as the COMPLETE set (whatever is not ticked is
 * off), or a preset for a supervisor, never both. You cannot give a power you do not hold yourself, so
 * those boxes are locked. Every save is confirmed with what it will allow and stop allowing.
 */
export default function PermissionEditor({
  member,
  viewerPermissions,
  onSaved,
  onCancel,
}: {
  member: StaffMember
  viewerPermissions: Readonly<Record<string, boolean | undefined>>
  onSaved: (next: StaffMember) => void
  onCancel: () => void
}) {
  const [before] = useState<PermissionDraft>(() => permissionDraft(member.permissions))
  const [draft, setDraft] = useState<PermissionDraft>(before)
  // What waits for a "yes": the checklist, or one of the two presets.
  const [confirming, setConfirming] = useState<'checklist' | SupervisorPreset | null>(null)

  const save = useAction((change: PermissionsChange) => staffApi.setPermissions(member.id, change))
  const diff = diffPermissions(before, draft)
  const changed = diff.granted.length + diff.revoked.length > 0
  const allOff = PERMISSIONS.every((key) => !draft[key])

  function toggle(key: Permission, on: boolean) {
    setDraft((prev) => ({ ...prev, [key]: on }))
    save.reset()
  }

  async function confirm() {
    if (!confirming) return
    const updated = await save.run(confirming === 'checklist' ? permissionsBody(draft) : { preset: confirming })
    if (updated) onSaved(updated)
  }

  const preset = SUPERVISOR_PRESETS.find((p) => p.value === confirming)

  return (
    <div className="space-y-4">
      <p className="text-sm text-mute">
        Tick what {member.fullName} may do, then review. You can only give a permission you hold yourself, so the ones you lack are locked. The change
        takes effect on their next request.
      </p>

      {confirming ? (
        <ConfirmPanel
          id="permissions-confirm"
          title={preset ? `Give ${member.fullName} the ${preset.label} supervisor permissions?` : `Save ${member.fullName}'s permissions?`}
          confirmLabel={preset ? `Apply ${preset.label}` : 'Save permissions'}
          pendingLabel="Saving…"
          pending={save.pending}
          error={save.error}
          onConfirm={confirm}
          onCancel={() => {
            save.reset()
            setConfirming(null)
          }}
        >
          {preset ? (
            <p>
              This replaces <b>all</b> of their permissions with the {preset.label} preset: {preset.description.toLowerCase()}
            </p>
          ) : (
            <>
              {diff.granted.length > 0 && (
                <p>
                  <b>They will be allowed to:</b> {diff.granted.map(permissionName).join('; ')}.
                </p>
              )}
              {diff.revoked.length > 0 && (
                <p>
                  <b>They will no longer be allowed to:</b> {diff.revoked.map(permissionName).join('; ')}.
                </p>
              )}
              {diff.granted.some((key) => SENSITIVE_PERMISSIONS.includes(key)) && (
                <p>“{permissionName('manage_supervisors')}” lets them change other people's permissions and roles.</p>
              )}
              {allOff && <p>This switches <b>every</b> permission off.</p>}
            </>
          )}
          <p>It takes effect on their next request.</p>
        </ConfirmPanel>
      ) : (
        <>
          {PERMISSION_GROUPS.map((group) => (
            <fieldset key={group.title} className="min-w-0">
              <legend className="mb-1.5 font-heading text-sm font-medium">{group.title}</legend>
              <ul className="space-y-2">
                {group.items.map((item) => {
                  const id = `perm-${item.key}`
                  const locked = !draft[item.key] && !mayGrant(viewerPermissions, item.key, before)
                  return (
                    <li key={item.key} className="flex items-start gap-2.5">
                      <input
                        id={id}
                        type="checkbox"
                        checked={draft[item.key]}
                        disabled={locked}
                        aria-describedby={`${id}-help`}
                        onChange={(event) => toggle(item.key, event.target.checked)}
                        className="mt-1 size-4"
                      />
                      <label htmlFor={id} className="min-w-0 text-sm">
                        <span className="font-medium">{item.label}</span>
                        <span id={`${id}-help`} className="block text-mute">
                          {item.help}
                          {locked && ' You do not hold this permission, so you cannot give it.'}
                        </span>
                      </label>
                    </li>
                  )
                })}
              </ul>
            </fieldset>
          ))}

          <div className="flex flex-wrap items-center gap-2">
            <Button variant="primary" onClick={() => setConfirming('checklist')} disabled={!changed}>
              Review changes…
            </Button>
            <Button onClick={onCancel}>Cancel</Button>
            {!changed && <span className="text-sm text-mute">Nothing has changed yet.</span>}
          </div>

          {member.role === 'supervisor' && (
            <div className="border-t border-line pt-4">
              <h3 className="text-sm font-semibold">Or start over from a preset</h3>
              <p className="mt-1 text-sm text-mute">A preset replaces the whole list. It is for supervisors only.</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {SUPERVISOR_PRESETS.map((p) => (
                  <Button key={p.value} onClick={() => setConfirming(p.value)} title={p.description}>
                    {p.label}…
                  </Button>
                ))}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  )
}
