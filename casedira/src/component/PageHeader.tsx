import type { ReactNode } from 'react'

/** The heading of a staff screen: title, one line under it, and the actions on the right (wrapping on a phone). */
export default function PageHeader({
  title,
  description,
  actions,
}: {
  title: string
  description?: ReactNode
  actions?: ReactNode
}) {
  return (
    <div className="mt-[26px] mb-5 flex flex-wrap items-end gap-3">
      <div className="min-w-0">
        <h1 className="text-[34px] phone:text-[26px]">{title}</h1>
        {description && <p className="mt-1 text-sm text-mute">{description}</p>}
      </div>
      {actions && <div className="ml-auto flex flex-wrap gap-2 phone:ml-0 phone:w-full">{actions}</div>}
    </div>
  )
}
