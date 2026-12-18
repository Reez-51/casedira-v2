import { Check, CircleCheck, GraduationCap, Inbox, KeyRound, type LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link, Navigate, useLocation } from 'react-router-dom'
import LinkButton from '../../../component/LinkButton'
import DashboardShowcase from '../../../component/site/DashboardShowcase'
import Reveal from '../../../component/site/Reveal'
import {
  CardGrid,
  Container,
  Eyebrow,
  FeatureCard,
  GridItem,
  IconTile,
  Section,
  SectionHeader,
} from '../../../component/site/SiteBlocks'
import { CaseWorkStage, IntakeStage, PermissionsStage } from '../../../component/site/Stages'
import { SOON_DAYS } from '../../../caseSignals'
import { useDocumentTitle } from '../../../hooks/useDocumentTitle'
import { PERMISSIONS } from '../../../permissions'
import { CASE_SECTIONS, PATHS } from '../../../routes'
import { BENEFITS, CASE_STEPS, HOME_FEATURES, STORIES, type Story } from '../../../site/content'
import { GET_STARTED } from '../../../site/navigation'
import { useApp } from '../../../state/AppContext'

const HERO_POINTS = [
  'No account needed to ask for help',
  'Urgent and safety cases are listed first',
  'Each person sees only what their permissions allow',
]

/** The hero: the wash behind the (transparent) header, the title, two actions, and the dashboard below them. */
function Hero() {
  return (
    <div className="relative isolate -mt-[72px] overflow-clip pt-[72px]">
      <div aria-hidden="true" className="absolute inset-0 -z-10 bg-wash dark:opacity-50" />
      <Container className="pt-24 text-center tablet:pt-16 phone:pt-10">
        <div className="animate-rise">
          <Eyebrow>Built for community legal teams</Eyebrow>
          <h1 data-display className="mx-auto mt-8 max-w-[900px] text-display text-balance phone:mt-6">
            Case management for community paralegals
          </h1>
          <p className="mx-auto mt-7 max-w-[720px] text-xl text-pretty text-ink/70 phone:mt-5 phone:text-base">
            From the first request for help to a closed case, CaseDira keeps every matter, deadline and document in one
            organised, permission-controlled place.
          </p>
          <div className="mt-10 flex flex-wrap justify-center gap-3 phone:mt-8">
            <LinkButton to={GET_STARTED} size="lg">
              Get Started
            </LinkButton>
            <LinkButton to={PATHS.features} variant="secondary" size="lg">
              Learn More
            </LinkButton>
          </div>
          <ul className="mt-9 flex flex-wrap justify-center gap-x-8 gap-y-2.5 phone:mx-auto phone:mt-7 phone:w-fit phone:flex-col phone:items-start">
            {HERO_POINTS.map((point) => (
              <li key={point} className="flex items-start gap-2 text-left text-[14.5px] text-ink/80">
                <Check size={16} className="mt-[3px] shrink-0 text-ok" aria-hidden="true" />
                {point}
              </li>
            ))}
          </ul>
        </div>

        <div className="mt-20 pb-24 tablet:mt-14 phone:mt-12 phone:pb-14">
          <DashboardShowcase />
        </div>
      </Container>
    </div>
  )
}

/**
 * Large type with the second half muted, and four counted facts under it. The facts are read from the
 * app's own lists (permissions, case sections, steps, the "due soon" window), so none can be typed wrong
 * or left behind when the product changes. They describe how the product is built, not how many people use it.
 */
const FACTS = [
  { value: PERMISSIONS.length, label: 'permissions decide who sees and does what' },
  { value: CASE_SECTIONS.length, label: 'sections in every case file' },
  { value: CASE_STEPS.length, label: 'steps from a request for help to a closed case' },
  { value: SOON_DAYS, label: 'days ahead that tasks and deadlines are surfaced' },
]

function StatementSection() {
  return (
    <Section className="pt-12 tablet:pt-4">
      <Reveal>
        <h2 data-display className="max-w-[980px] text-title text-balance">
          One place for every matter, deadline and document.{' '}
          <span className="text-ink/55">
            Urgent cases are listed first, and each person sees only what their permissions allow.
          </span>
        </h2>
      </Reveal>
      <Reveal delay={120}>
        <dl className="mt-16 grid grid-cols-4 gap-x-8 gap-y-10 border-t border-line pt-10 tablet:grid-cols-2 phone:mt-10 phone:pt-8">
          {FACTS.map((f) => (
            <div key={f.label} className="flex flex-col">
              <dd className="order-first font-heading text-[56px]/none font-semibold tracking-[-0.04em] text-brand tabular-nums phone:text-[44px]">
                {f.value}
              </dd>
              <dt className="mt-3 max-w-[220px] text-[15px] text-pretty text-ink/70">{f.label}</dt>
            </div>
          ))}
        </dl>
      </Reveal>
    </Section>
  )
}

const STAGES: Record<Story['id'], ReactNode> = {
  intake: <IntakeStage />,
  case: <CaseWorkStage />,
  team: <PermissionsStage />,
}

function StoryRow({ story, flip }: { story: Story; flip: boolean }) {
  return (
    <div className="grid grid-cols-2 items-center gap-20 tablet:grid-cols-1 tablet:gap-10">
      <Reveal className={flip ? 'order-2 tablet:order-none' : ''}>
        <Eyebrow>{story.eyebrow}</Eyebrow>
        <h2 data-display className="mt-6 text-story text-balance">
          {story.title}
        </h2>
        <p className="mt-5 max-w-[520px] text-lg text-pretty text-ink/70 phone:text-base">{story.text}</p>
        <ul className="mt-7 space-y-3.5">
          {story.points.map((p) => (
            <li key={p} className="flex items-start gap-3 text-[15.5px]">
              <CircleCheck size={20} className="mt-0.5 shrink-0 text-brand" aria-hidden="true" />
              <span>{p}</span>
            </li>
          ))}
        </ul>
        <p className="mt-8">
          <LinkButton to={story.link.to} variant="secondary">
            {story.link.label}
            <span aria-hidden="true">→</span>
          </LinkButton>
        </p>
      </Reveal>
      <Reveal delay={120}>{STAGES[story.id]}</Reveal>
    </div>
  )
}

function StoriesSection() {
  return (
    <Section id="features" className="py-16 tablet:py-12">
      <div className="space-y-32 tablet:space-y-20">
        {STORIES.map((story, i) => (
          <StoryRow key={story.id} story={story} flip={i % 2 === 1} />
        ))}
      </div>
    </Section>
  )
}

function FeaturesSection() {
  return (
    <Section tone="soft">
      <Reveal>
        <SectionHeader eyebrow="Features" title="Everything a community legal team needs in one place">
          From the first request to the last note, the tools are built around how paralegals actually work.
        </SectionHeader>
      </Reveal>
      <CardGrid>
        {HOME_FEATURES.map((f, i) => (
          <GridItem key={f.title} index={i}>
            <FeatureCard icon={f.icon} title={f.title}>
              {f.text}
            </FeatureCard>
          </GridItem>
        ))}
      </CardGrid>
      <Reveal className="mt-12 text-center">
        <LinkButton to={PATHS.features} variant="secondary" size="lg">
          See all features
        </LinkButton>
      </Reveal>
    </Section>
  )
}

function HowItWorksSection() {
  return (
    <Section id="how-it-works">
      <Reveal>
        <SectionHeader eyebrow="How it works" title="From a request for help to a closed case">
          Five steps, the same for every matter, so nothing depends on one person remembering.
        </SectionHeader>
      </Reveal>
      <Reveal delay={100}>
        <div className="mt-16 rounded-[36px] bg-soft p-12 tablet:p-8 phone:mt-10 phone:rounded-[24px] phone:p-6">
          <ol className="relative grid grid-cols-5 gap-8 tablet:grid-cols-1 tablet:gap-0">
            <span aria-hidden="true" className="absolute inset-x-[10%] top-[19px] h-px bg-ink/15 tablet:hidden" />
            <span aria-hidden="true" className="absolute top-5 bottom-5 left-[19px] hidden w-px bg-ink/15 tablet:block" />
            {CASE_STEPS.map((step, i) => (
              <li key={step.title} className="relative tablet:flex tablet:gap-5 tablet:pb-8 tablet:last:pb-0">
                <span
                  aria-hidden="true"
                  className="relative grid size-10 shrink-0 place-items-center rounded-full bg-primary text-sm font-semibold text-white shadow-button ring-8 ring-soft"
                >
                  {i + 1}
                </span>
                <div className="tablet:pt-1.5">
                  <h3 className="mt-6 text-[17px] tablet:mt-0">
                    <span className="sr-only">Step {i + 1}: </span>
                    {step.title}
                  </h3>
                  <p className="mt-2 text-sm text-pretty text-ink/70">{step.text}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </Reveal>
      <Reveal className="mt-12 text-center">
        <LinkButton to={PATHS.howItWorks} variant="secondary" size="lg">
          See how it works in detail
        </LinkButton>
      </Reveal>
    </Section>
  )
}

function BenefitsSection() {
  return (
    <Section id="benefits" tone="soft">
      <div className="grid grid-cols-[1fr_1.1fr] items-start gap-20 tablet:grid-cols-1 tablet:gap-12">
        <Reveal className="sticky top-28 tablet:static">
          <SectionHeader eyebrow="Benefits" title="Less chasing. More time for the people you help." align="left">
            CaseDira takes care of the tracking, so paralegals can spend their attention on the case in front of them.
          </SectionHeader>
          <div className="mt-9">
            <LinkButton to={PATHS.about} variant="secondary" size="lg">
              About CaseDira
            </LinkButton>
          </div>
        </Reveal>

        <ul className="space-y-4">
          {BENEFITS.map((b, i) => (
            <li key={b.title}>
              <Reveal delay={i * 70}>
                <div className="flex gap-4 rounded-[22px] border border-line bg-surface p-6 transition duration-300 hover:-translate-y-0.5 hover:border-brand/30 hover:shadow-float">
                  <CircleCheck size={24} className="mt-0.5 shrink-0 text-brand" aria-hidden="true" />
                  <div>
                    <h3 className="text-[17px]">{b.title}</h3>
                    <p className="mt-1.5 text-[15px] text-pretty text-ink/70">{b.text}</p>
                  </div>
                </div>
              </Reveal>
            </li>
          ))}
        </ul>
      </div>
    </Section>
  )
}

function StartCard({
  icon,
  title,
  children,
  actions,
}: {
  icon: LucideIcon
  title: string
  children: ReactNode
  actions: ReactNode
}) {
  return (
    <article className="flex h-full flex-col rounded-[24px] bg-surface p-7 text-left text-ink shadow-float">
      <IconTile icon={icon} />
      <h3 className="mt-5 text-lg">{title}</h3>
      <p className="mt-2 flex-1 text-[15px] text-pretty text-ink/70">{children}</p>
      <div className="mt-6 flex flex-col gap-2.5 [&>a]:w-full">{actions}</div>
    </article>
  )
}

/** The page's closing call to action, and the target of every "Get started" (`/#get-started`). */
function GetStartedSection() {
  const { authenticated, authLoading } = useApp()
  const staff = !authLoading && authenticated

  return (
    <Section id="get-started">
      <Reveal>
        <div className="relative isolate overflow-hidden rounded-[36px] bg-hero px-10 pt-24 pb-16 text-center text-white tablet:px-6 phone:rounded-[24px] phone:px-4 phone:py-14">
          <div aria-hidden="true" className="absolute -top-32 left-1/2 -z-10 size-[560px] -translate-x-1/2 rounded-full bg-primary-light/20 blur-3xl" />
          <h2 data-display className="mx-auto max-w-[720px] text-title text-balance">
            How would you like to start?
          </h2>
          <p className="mx-auto mt-5 max-w-[560px] text-lg text-pretty text-white/80">
            Choose the path that fits you. Asking for help and applying to join are open to everyone.
          </p>

          <div className="mt-14 grid grid-cols-3 gap-5 tablet:grid-cols-1 phone:mt-10">
            <StartCard
              icon={Inbox}
              title="I need legal help"
              actions={
                <>
                  <LinkButton to={PATHS.submit}>Submit a case</LinkButton>
                  <LinkButton to={PATHS.submitStatus} variant="secondary">
                    Check on a submission
                  </LinkButton>
                </>
              }
            >
              Tell us about your situation in your own words. No account is needed, and you can check progress later.
            </StartCard>

            <StartCard
              icon={GraduationCap}
              title="I want to become a paralegal"
              actions={
                <>
                  <LinkButton to={PATHS.apply}>Apply</LinkButton>
                  <LinkButton to={PATHS.applyStatus} variant="secondary">
                    Check on an application
                  </LinkButton>
                </>
              }
            >
              Apply through the open form. The team reviews every application and invites the people it accepts.
            </StartCard>

            <StartCard
              icon={KeyRound}
              title="I am part of the team"
              actions={
                <LinkButton to={staff ? PATHS.dashboard : PATHS.login}>{staff ? 'Open the dashboard' : 'Sign in'}</LinkButton>
              }
            >
              {staff
                ? 'You are signed in. Your cases, tasks and deadlines are on the dashboard.'
                : 'Sign in to your cases, tasks and deadlines. Accounts are created by invitation.'}
            </StartCard>
          </div>

          <p className="mt-10 text-sm text-white/80">
            Want to talk first?{' '}
            <Link to={PATHS.contact} className="font-semibold text-white underline underline-offset-4 hover:text-white/90">
              Contact us
            </Link>
          </p>
        </div>
      </Reveal>
    </Section>
  )
}

/**
 * `/`: the public home page. It is open to everyone. Links made before the dashboard moved to `/dashboard`
 * (`/?case=...`, `/?page=2`) are carried over to it, so a shared case link still opens the case.
 */
export default function HomePage() {
  useDocumentTitle()
  const { search } = useLocation()
  const params = new URLSearchParams(search)

  if (params.has('case') || params.has('page')) {
    return <Navigate to={{ pathname: PATHS.dashboard, search }} replace />
  }

  return (
    <>
      <Hero />
      <StatementSection />
      <StoriesSection />
      <FeaturesSection />
      <HowItWorksSection />
      <BenefitsSection />
      <GetStartedSection />
    </>
  )
}
