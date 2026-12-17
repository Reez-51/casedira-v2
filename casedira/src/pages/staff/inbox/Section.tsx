import type { ReactNode } from 'react'

const TONES = {
  plain: 'border-line bg-surface',
  /** Safety-sensitive: the words say so too, the colour only helps. */
  alert: 'border-bad/40 bg-bad-soft',
  notice: 'border-warn/40 bg-warn-soft',
}

/** A titled card of a detail screen. The heading is an h2: the page header owns the h1. */
export function Section({
  id,
  title,
  tone = 'plain',
  children,
}: {
  id: string
  title: string
  tone?: keyof typeof TONES
  children: ReactNode
}) {
  return (
    <section aria-labelledby={id} className={`min-w-0 rounded-[16px] border p-5 phone:p-4 ${TONES[tone]}`}>
      <h2 id={id} className="mb-3 text-[20px]">
        {title}
      </h2>
      {children}
    </section>
  )
}

export interface Fact {
  label: string
  /** Text from the API is passed as a string and shown as text. Nothing here is ever parsed as HTML. */
  value: ReactNode
  /** Leave the row out when there is nothing to say (default: show a dash). */
  hideWhenEmpty?: boolean
}

const isEmpty = (value: ReactNode) => value === null || value === undefined || value === '' || value === false

/** Label / value pairs. On a phone the label sits above its value. */
export function Facts({ items }: { items: readonly Fact[] }) {
  const shown = items.filter((i) => !(i.hideWhenEmpty && isEmpty(i.value)))
  return (
    <dl className="grid grid-cols-[minmax(110px,190px)_minmax(0,1fr)] gap-x-4 gap-y-2.5 text-sm phone:grid-cols-1 phone:gap-y-0">
      {shown.map((item) => (
        <div key={item.label} className="contents">
          <dt className="text-mute phone:mt-2.5">{item.label}</dt>
          <dd className="min-w-0 break-words">{isEmpty(item.value) ? '—' : item.value}</dd>
        </div>
      ))}
    </dl>
  )
}

/** Longer writing from a person (a description, notes): its line breaks are kept, and it wraps. */
export function Longtext({ children }: { children: string }) {
  return <p className="text-sm break-words whitespace-pre-wrap">{children}</p>
}

/** A labelled paragraph of longer writing; nothing is drawn when there is none. */
export function Passage({ label, text }: { label: string; text: string | null }) {
  if (!text || !text.trim()) return null
  return (
    <div className="mt-4 first:mt-0">
      <h3 className="mb-1 text-sm font-semibold">{label}</h3>
      <Longtext>{text}</Longtext>
    </div>
  )
}
