import { Check } from 'lucide-react'
import LinkButton from '../../../component/LinkButton'
import { CtaBand, PageHero, Section, SectionHeader } from '../../../component/site/SiteBlocks'
import { useDocumentTitle } from '../../../hooks/useDocumentTitle'
import { PATHS } from '../../../routes'
import { CASE_STEPS, JOIN_STEPS } from '../../../site/content'
import { GET_STARTED } from '../../../site/navigation'

/** `/how-it-works`: the life of a case, step by step, and how a new colleague joins. */
export default function HowItWorksPage() {
  useDocumentTitle('How it works')

  return (
    <>
      <PageHero
        eyebrow="How it works"
        title="From a request for help to a closed case"
        actions={
          <LinkButton to={GET_STARTED} size="lg">
            Get started
          </LinkButton>
        }
      >
        Every matter follows the same five steps. The same path for everyone means nothing depends on one person
        remembering.
      </PageHero>

      <Section>
        <SectionHeader eyebrow="The life of a case" title="Five steps, the same every time" />
        <ol className="mx-auto mt-12 max-w-[820px] space-y-6 phone:mt-8">
          {CASE_STEPS.map((step, i) => (
            <li
              key={step.title}
              className="relative flex gap-5 before:absolute before:top-12 before:-bottom-6 before:left-[21px] before:w-px before:bg-line last:before:hidden phone:gap-3.5"
            >
              <span
                aria-hidden="true"
                className="relative z-10 grid size-11 shrink-0 place-items-center rounded-full bg-primary text-base font-semibold text-white"
              >
                {i + 1}
              </span>
              <div className="min-w-0 flex-1 rounded-[18px] border border-line bg-surface p-6 shadow-[0_4px_16px_rgba(0,0,0,0.04)] transition-colors duration-200 hover:border-brand/40 phone:p-4">
                <h3 className="text-xl">
                  <span className="sr-only">Step {i + 1}: </span>
                  {step.title}
                </h3>
                <p className="mt-2 text-mute">{step.text}</p>
                <ul className="mt-4 space-y-2">
                  {step.points.map((point) => (
                    <li key={point} className="flex items-start gap-2.5 text-[15px]">
                      <Check size={18} className="mt-0.5 shrink-0 text-ok" aria-hidden="true" />
                      {point}
                    </li>
                  ))}
                </ul>
                {step.link && (
                  <p className="mt-4">
                    <LinkButton to={step.link.to} variant="secondary">
                      {step.link.label}
                    </LinkButton>
                  </p>
                )}
              </div>
            </li>
          ))}
        </ol>
      </Section>

      <Section tone="soft">
        <SectionHeader eyebrow="Joining the team" title="How a new colleague comes on board">
          Access is given on purpose: people are invited, and each one chooses their own password.
        </SectionHeader>
        <ol className="mt-12 grid grid-cols-4 gap-5 tablet:grid-cols-2 phone:mt-8 phone:grid-cols-1">
          {JOIN_STEPS.map((step, i) => (
            <li key={step.title} className="flex flex-col rounded-[18px] border border-line bg-surface p-5 shadow-[0_4px_16px_rgba(0,0,0,0.04)]">
              <span aria-hidden="true" className="grid size-9 place-items-center rounded-full bg-brand-soft text-sm font-semibold text-brand">
                {i + 1}
              </span>
              <h3 className="mt-4 text-base">
                <span className="sr-only">Step {i + 1}: </span>
                {step.title}
              </h3>
              <p className="mt-2 flex-1 text-sm text-mute">{step.text}</p>
              {step.link && (
                <p className="mt-4">
                  <LinkButton to={step.link.to} variant="secondary">
                    {step.link.label}
                  </LinkButton>
                </p>
              )}
            </li>
          ))}
        </ol>
      </Section>

      <CtaBand
        title="Start with the step that is yours"
        primary={{ to: GET_STARTED, label: 'Get started' }}
        secondary={{ to: PATHS.contact, label: 'Contact us' }}
      >
        Ask for help, apply to join, or sign in. Or get in touch if you want to talk it through first.
      </CtaBand>
    </>
  )
}
