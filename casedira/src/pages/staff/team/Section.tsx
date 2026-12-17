import type { ReactNode } from 'react'

/** One card of a staff page: an h2, an optional line under it, then the content. */
export default function Section({
  id,
  title,
  description,
  actions,
  children,
}: {
  /** Used to label the region for screen readers (`${id}-heading`). */
  id: string
  title: string
  description?: ReactNode
  actions?: ReactNode
  children: ReactNode
}) {
  return (
    <section aria-labelledby={`${id}-heading`} className="mt-5 rounded-[16px] border border-line bg-surface p-5 phone:p-4">
      <div className="mb-3 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 id={`${id}-heading`} className="text-xl">
            {title}
          </h2>
          {description && <p className="mt-1 text-sm text-mute">{description}</p>}
        </div>
        {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
      </div>
      {children}
    </section>
  )
}
