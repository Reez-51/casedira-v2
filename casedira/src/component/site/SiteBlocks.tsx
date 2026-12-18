import type { LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import type { To } from 'react-router-dom'
import LinkButton from '../LinkButton'
import Reveal from './Reveal'

/** The width every section shares. */
export function Container({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`mx-auto w-full max-w-[1180px] px-6 phone:px-5 ${className}`}>{children}</div>
}

/**
 * A band of the page. `tone="soft"` is the quiet alternate background. `id` makes it a link target
 * (`/#get-started`); `scroll-mt-24` keeps the target's top clear of the sticky header (72px).
 */
export function Section({
  id,
  tone = 'plain',
  children,
  className = '',
}: {
  id?: string
  tone?: 'plain' | 'soft'
  children: ReactNode
  className?: string
}) {
  return (
    <section id={id} className={`scroll-mt-24 py-28 tablet:py-20 phone:py-16 ${tone === 'soft' ? 'bg-soft' : ''} ${className}`}>
      <Container>{children}</Container>
    </section>
  )
}

/** The small outlined label above a title ("Features", "How it works"): a pill with a brand dot. */
export function Eyebrow({ children }: { children: ReactNode }) {
  return (
    <p className="inline-flex items-center gap-2 rounded-full border border-line bg-surface/80 px-3.5 py-1.5 text-[13px] font-medium text-ink/80 shadow-[0_1px_2px_rgb(0_0_0/0.04)] backdrop-blur">
      <span aria-hidden="true" className="size-1.5 rounded-full bg-brand" />
      {children}
    </p>
  )
}

/** An eyebrow, a large title and an intro, centred or left. `as` keeps the outline right (h1 only once per page). */
export function SectionHeader({
  eyebrow,
  title,
  children,
  align = 'center',
  as: Tag = 'h2',
}: {
  eyebrow?: string
  title: string
  children?: ReactNode
  align?: 'center' | 'left'
  as?: 'h1' | 'h2'
}) {
  return (
    <div className={`max-w-[720px] ${align === 'center' ? 'mx-auto text-center' : ''}`}>
      {eyebrow && <Eyebrow>{eyebrow}</Eyebrow>}
      <Tag data-display className={`${eyebrow ? 'mt-5' : ''} text-title text-balance`}>
        {title}
      </Tag>
      {children && <p className="mt-5 text-lg text-pretty text-ink/70 phone:text-base">{children}</p>}
    </div>
  )
}

/**
 * The top of an inner page: the brand wash (which also sits behind the transparent header, hence the
 * 72px pulled up and put back as padding), the one h1, and a lead paragraph.
 */
export function PageHero({
  eyebrow,
  title,
  children,
  actions,
}: {
  eyebrow: string
  title: string
  children: ReactNode
  actions?: ReactNode
}) {
  return (
    <div className="relative isolate -mt-[72px] overflow-clip pt-[72px]">
      <div aria-hidden="true" className="absolute inset-0 -z-10 bg-wash dark:opacity-50" />
      <Container className="py-24 tablet:py-20 phone:py-14">
        <div className="max-w-[820px] animate-rise">
          <Eyebrow>{eyebrow}</Eyebrow>
          <h1 data-display className="mt-6 text-headline text-balance">
            {title}
          </h1>
          <p className="mt-6 max-w-[640px] text-xl text-pretty text-ink/70 phone:text-base">{children}</p>
          {actions && <div className="mt-9 flex flex-wrap gap-3">{actions}</div>}
        </div>
      </Container>
    </div>
  )
}

/** The rounded brand-tinted square an icon sits in. Decorative: the words beside it say what it is. */
export function IconTile({ icon: Icon, size = 'md' }: { icon: LucideIcon; size?: 'md' | 'lg' }) {
  return (
    <span
      aria-hidden="true"
      className={`grid shrink-0 place-items-center bg-brand-soft text-brand ${size === 'lg' ? 'size-14 rounded-2xl' : 'size-11 rounded-[14px]'}`}
    >
      <Icon size={size === 'lg' ? 26 : 22} strokeWidth={1.75} />
    </span>
  )
}

/** One feature: icon, title, a sentence or two, and optionally a link to the real screen. */
export function FeatureCard({
  icon,
  title,
  children,
  link,
}: {
  icon: LucideIcon
  title: string
  children: ReactNode
  link?: { to: To; label: string }
}) {
  return (
    <article className="flex h-full flex-col rounded-[22px] border border-line bg-surface p-7 transition duration-300 hover:-translate-y-1 hover:border-brand/30 hover:shadow-float">
      <IconTile icon={icon} />
      <h3 className="mt-5 text-lg">{title}</h3>
      <p className="mt-2 flex-1 text-[15px] text-pretty text-ink/70">{children}</p>
      {link && (
        <p className="mt-4">
          <LinkButton to={link.to} variant="ghost" size="md" className="-ml-3">
            {link.label}
            <span aria-hidden="true">→</span>
          </LinkButton>
        </p>
      )}
    </article>
  )
}

/** A responsive card grid: 3 across, 2 on a tablet, 1 on a phone. Each card rises in as it scrolls into view. */
export function CardGrid({ children }: { children: ReactNode }) {
  return <div className="mt-14 grid grid-cols-3 gap-5 tablet:grid-cols-2 phone:mt-10 phone:grid-cols-1">{children}</div>
}

/** One card of a `CardGrid`, with a short stagger by position. */
export function GridItem({ index, children }: { index: number; children: ReactNode }) {
  return (
    <Reveal delay={(index % 3) * 90} className="h-full">
      {children}
    </Reveal>
  )
}

/** The brand-gradient band that closes a page with one clear next step. */
export function CtaBand({
  title,
  children,
  primary,
  secondary,
}: {
  title: string
  children: ReactNode
  primary: { to: To; label: string }
  secondary?: { to: To; label: string }
}) {
  return (
    <Section>
      <Reveal>
        <div className="relative isolate overflow-hidden rounded-[32px] bg-hero px-8 py-20 text-center text-white phone:rounded-[24px] phone:px-5 phone:py-14">
          <div aria-hidden="true" className="absolute -top-28 left-1/2 -z-10 size-[460px] -translate-x-1/2 rounded-full bg-primary-light/20 blur-3xl" />
          <h2 data-display className="mx-auto max-w-[680px] text-title text-balance">
            {title}
          </h2>
          <p className="mx-auto mt-5 max-w-[560px] text-lg text-pretty text-white/80">{children}</p>
          <div className="mt-10 flex flex-wrap justify-center gap-3">
            <LinkButton to={primary.to} variant="light" size="lg">
              {primary.label}
            </LinkButton>
            {secondary && (
              <LinkButton to={secondary.to} variant="outlineLight" size="lg">
                {secondary.label}
              </LinkButton>
            )}
          </div>
        </div>
      </Reveal>
    </Section>
  )
}
