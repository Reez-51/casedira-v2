import type { ReactNode } from 'react'

/** A card holding a titled group of facts (`<dl>`), two columns on a desktop and one on a phone. */
export function CaseDetailGroup({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="rounded-[16px] border border-line bg-surface p-5 phone:p-4">
      <h2 id={id} className="mb-4 text-[20px]">
        {title}
      </h2>
      <dl className="grid grid-cols-2 gap-x-6 gap-y-4 phone:grid-cols-1">{children}</dl>
    </section>
  )
}

/**
 * One fact. An empty value says "Not recorded" rather than leaving a blank, so a missing detail is
 * never mistaken for one that was not loaded. `wide` takes the whole row (the long texts).
 */
export function CaseDetail({
  label,
  children,
  wide = false,
  multiline = false,
}: {
  label: string
  children?: ReactNode
  wide?: boolean
  /** Keep the line breaks the person typed (descriptions, notes). Plain text only: never HTML. */
  multiline?: boolean
}) {
  const empty = children === null || children === undefined || children === false || children === ''
  return (
    <div className={`min-w-0 ${wide ? 'col-span-2 phone:col-span-1' : ''}`}>
      <dt className="text-xs font-medium tracking-wide text-mute uppercase">{label}</dt>
      <dd className={`mt-1 text-sm break-words ${multiline ? 'whitespace-pre-wrap' : ''}`}>
        {empty ? <span className="text-mute">Not recorded</span> : children}
      </dd>
    </div>
  )
}
