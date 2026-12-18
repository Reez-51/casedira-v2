import { CardGrid, CtaBand, FeatureCard, PageHero, Section, SectionHeader } from '../../../component/site/SiteBlocks'
import LinkButton from '../../../component/LinkButton'
import { useDocumentTitle } from '../../../hooks/useDocumentTitle'
import { PATHS } from '../../../routes'
import { FEATURE_GROUPS } from '../../../site/content'
import { GET_STARTED } from '../../../site/navigation'

/** `/features`: every major capability, grouped, each a card. Cards link to the real public screen where there is one. */
export default function FeaturesPage() {
  useDocumentTitle('Features')

  return (
    <>
      <PageHero
        eyebrow="Features"
        title="Everything a community legal team needs, in one place"
        actions={
          <>
            <LinkButton to={GET_STARTED} size="lg">
              Get started
            </LinkButton>
            <LinkButton to={PATHS.howItWorks} variant="secondary" size="lg">
              See how it works
            </LinkButton>
          </>
        }
      >
        From the first request for help to a closed case: intake, case work, deadlines, and the people and permissions
        behind them.
      </PageHero>

      {FEATURE_GROUPS.map((group, i) => (
        <Section key={group.id} id={group.id} tone={i % 2 === 1 ? 'soft' : 'plain'}>
          <SectionHeader eyebrow={`Features · ${i + 1} of ${FEATURE_GROUPS.length}`} title={group.title} align="left">
            {group.intro}
          </SectionHeader>
          <CardGrid>
            {group.features.map((f) => (
              <FeatureCard key={f.title} icon={f.icon} title={f.title} link={f.link}>
                {f.text}
              </FeatureCard>
            ))}
          </CardGrid>
        </Section>
      ))}

      <CtaBand
        title="Ready to put your caseload in order?"
        primary={{ to: GET_STARTED, label: 'Get started' }}
        secondary={{ to: PATHS.contact, label: 'Contact us' }}
      >
        Choose how you want to begin, or get in touch and tell us about your team.
      </CtaBand>
    </>
  )
}
