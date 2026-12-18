import { Eye, HeartHandshake, KeyRound, ShieldCheck, Smartphone, Target, type LucideIcon } from 'lucide-react'
import LinkButton from '../../../component/LinkButton'
import { CardGrid, CtaBand, FeatureCard, IconTile, PageHero, Section, SectionHeader } from '../../../component/site/SiteBlocks'
import { useDocumentTitle } from '../../../hooks/useDocumentTitle'
import { PATHS } from '../../../routes'
import { GET_STARTED } from '../../../site/navigation'
import { PRINCIPLES } from '../../../site/content'

const PRINCIPLE_ICONS: readonly LucideIcon[] = [ShieldCheck, KeyRound, Smartphone, HeartHandshake]

const DOES = [
  'Takes in requests for help through an open form, with no account needed.',
  'Helps a team triage those requests and turn the right ones into cases.',
  'Keeps each case’s notes, parties, documents, tasks and history together.',
  'Surfaces urgent matters, safety concerns and overdue deadlines.',
  'Controls who can see and do what, with the rules enforced by the server.',
]

/** `/about`: what CaseDira is, what it is for, and what it stands on. */
export default function AboutPage() {
  useDocumentTitle('About')

  return (
    <>
      <PageHero eyebrow="About CaseDira" title="Built to help community paralegals help their communities">
        CaseDira is a case-management platform for community legal teams. It gives paralegals one dependable place to
        receive requests for help, organise the work, and follow every matter through to its end.
      </PageHero>

      <Section>
        <div className="grid grid-cols-2 items-start gap-14 tablet:grid-cols-1 tablet:gap-10">
          <div>
            <SectionHeader eyebrow="Our purpose" title="Good legal help should not depend on a good filing system" align="left">
              Community paralegals often work with little, across many matters at once. The risk is rarely a lack of care;
              it is a deadline that slips, a note that is missed, or a request that is never seen. CaseDira exists so that
              the process carries some of that weight.
            </SectionHeader>
            <p className="mt-4 text-mute">
              It brings requests, cases, people and dates into one organised record, and makes the things that cannot wait
              impossible to overlook.
            </p>
          </div>

          <div className="rounded-[18px] border border-line bg-surface p-6 shadow-[0_4px_16px_rgba(0,0,0,0.04)]">
            <h3 className="text-lg">What the platform does</h3>
            <ul className="mt-4 space-y-3">
              {DOES.map((item) => (
                <li key={item} className="flex gap-3 text-[15px]">
                  <span aria-hidden="true" className="mt-2 size-1.5 shrink-0 rounded-full bg-brand" />
                  {item}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </Section>

      <Section tone="soft">
        <SectionHeader eyebrow="Mission and vision" title="Where we are going, and why" />
        <div className="mt-12 grid grid-cols-2 gap-5 phone:mt-8 phone:grid-cols-1">
          <article className="rounded-[18px] border border-line bg-surface p-7 shadow-[0_4px_16px_rgba(0,0,0,0.04)]">
            <IconTile icon={Target} size="lg" />
            <h3 className="mt-5 text-xl">Our mission</h3>
            <p className="mt-3 text-mute">
              To give community paralegals a dependable place to receive, organise and follow through on requests for legal
              help, so that no one’s matter is lost for want of a process.
            </p>
          </article>
          <article className="rounded-[18px] border border-line bg-surface p-7 shadow-[0_4px_16px_rgba(0,0,0,0.04)]">
            <IconTile icon={Eye} size="lg" />
            <h3 className="mt-5 text-xl">Our vision</h3>
            <p className="mt-3 text-mute">
              A community in which anyone who needs legal help can ask for it simply, and be supported by a
              well-organised, accountable team.
            </p>
          </article>
        </div>
      </Section>

      <Section>
        <SectionHeader eyebrow="What it stands on" title="Four ideas that shape the product">
          Each one shows up in how the app behaves, not only in how we describe it.
        </SectionHeader>
        <CardGrid>
          {PRINCIPLES.map((p, i) => (
            <FeatureCard key={p.title} icon={PRINCIPLE_ICONS[i]} title={p.title}>
              {p.text}
            </FeatureCard>
          ))}
        </CardGrid>
        <div className="mt-10 text-center">
          <LinkButton to={PATHS.features} variant="secondary" size="lg">
            Explore the features
          </LinkButton>
        </div>
      </Section>

      <CtaBand
        title="See whether CaseDira fits your team"
        primary={{ to: GET_STARTED, label: 'Get started' }}
        secondary={{ to: PATHS.contact, label: 'Contact us' }}
      >
        Choose how you want to begin, or get in touch and tell us about your work.
      </CtaBand>
    </>
  )
}
