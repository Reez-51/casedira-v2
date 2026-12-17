import { PERMISSION_GROUPS, permissionDraft } from '../../../../forms/staff'
import { PERMISSIONS } from '../../../../permissions'

/**
 * What a person may do, read-only: the permissions that are granted (grouped, with a line saying what
 * each lets them do), and the others folded away. Only keys that are exactly `true` count.
 */
export default function PermissionList({ granted }: { granted: Readonly<Record<string, boolean | undefined>> }) {
  const draft = permissionDraft(granted)
  const on = PERMISSIONS.filter((key) => draft[key])
  const off = PERMISSIONS.length - on.length

  // A key this app does not know about, that the server says is on: shown, never dropped.
  const unknown = Object.keys(granted).filter((key) => granted[key] === true && !(PERMISSIONS as readonly string[]).includes(key))

  if (on.length === 0 && unknown.length === 0) {
    return <p className="text-sm text-mute">No permissions are granted.</p>
  }

  return (
    <div className="space-y-4">
      {PERMISSION_GROUPS.map((group) => {
        const items = group.items.filter((item) => draft[item.key])
        if (items.length === 0) return null
        return (
          <div key={group.title}>
            <h3 className="mb-1.5 text-sm font-semibold text-mute">{group.title}</h3>
            <ul className="space-y-1.5">
              {items.map((item) => (
                <li key={item.key} className="flex gap-2 text-sm">
                  <span aria-hidden="true" className="text-ok">
                    ✓
                  </span>
                  <span className="min-w-0">
                    <span className="font-medium">{item.label}</span>
                    <span className="block text-mute">{item.help}</span>
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )
      })}
      {unknown.length > 0 && (
        <p className="text-sm text-mute">Also: {unknown.map((key) => key.replaceAll('_', ' ')).join(', ')}.</p>
      )}
      {off > 0 && <p className="text-xs text-mute">{off} of the {PERMISSIONS.length} permissions are not granted.</p>}
    </div>
  )
}
