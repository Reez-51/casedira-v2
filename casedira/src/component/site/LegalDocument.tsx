import { Info } from 'lucide-react'
import { Link } from 'react-router-dom'
import { formatDate } from '../../format'
import { PATHS } from '../../routes'
import { LEGAL_LAST_UPDATED, LEGAL_REVIEWED, type LegalDoc } from '../../site/legal'
import { Container, PageHero } from './SiteBlocks'

/** A structured legal page: a header with the date, a notice while the text is a draft, a contents list and numbered sections. */
export default function LegalDocument({ doc }: { doc: LegalDoc }) {
  return (
    <>
      <PageHero eyebrow="Legal" title={doc.title}>
        {doc.intro}
      </PageHero>

      <section className="py-14 phone:py-10">
        <Container>
          <p className="text-sm text-mute">
            Last updated <time dateTime={LEGAL_LAST_UPDATED}>{formatDate(LEGAL_LAST_UPDATED)}</time>
          </p>

          {!LEGAL_REVIEWED && (
            <div role="note" className="mt-5 flex gap-3 rounded-[14px] border border-line bg-soft p-4 text-sm">
              <Info size={18} className="mt-0.5 shrink-0 text-brand" aria-hidden="true" />
              <p>
                <strong className="font-semibold">This is a draft.</strong> It describes how the service works today, but
                a lawyer has not yet reviewed it. The organisation will replace it with its own reviewed text.
              </p>
            </div>
          )}

          <div className="mt-10 grid grid-cols-[240px_1fr] items-start gap-12 tablet:grid-cols-1 tablet:gap-8">
            <nav
              aria-label="Contents"
              className="sticky top-24 rounded-[14px] border border-line bg-surface p-4 tablet:static"
            >
              <p className="text-sm font-semibold">Contents</p>
              <ol className="mt-3 space-y-1.5 text-sm">
                {doc.sections.map((s, i) => (
                  <li key={s.id}>
                    <a href={`#${s.id}`} className="text-mute transition-colors hover:text-brand">
                      <span className="tabular-nums">{i + 1}.</span> {s.title}
                    </a>
                  </li>
                ))}
              </ol>
            </nav>

            <div className="max-w-[720px] space-y-10">
              {doc.sections.map((s, i) => (
                <section key={s.id} id={s.id} className="scroll-mt-24">
                  <h2 className="text-2xl">
                    <span className="tabular-nums text-mute">{i + 1}.</span> {s.title}
                  </h2>
                  {s.paragraphs?.map((p) => (
                    <p key={p} className="mt-3 text-[16px]/[1.7]">
                      {p}
                    </p>
                  ))}
                  {s.bullets && (
                    <ul className="mt-3 list-disc space-y-2 pl-5 text-[16px]/[1.7] marker:text-brand">
                      {s.bullets.map((b) => (
                        <li key={b}>{b}</li>
                      ))}
                    </ul>
                  )}
                  {s.closing?.map((p) => (
                    <p key={p} className="mt-3 text-[16px]/[1.7]">
                      {p}
                    </p>
                  ))}
                  {s.id === 'contact' && (
                    <p className="mt-3">
                      <Link to={PATHS.contact} className="font-semibold text-brand hover:underline">
                        Go to the contact page
                      </Link>
                    </p>
                  )}
                </section>
              ))}
            </div>
          </div>
        </Container>
      </section>
    </>
  )
}
