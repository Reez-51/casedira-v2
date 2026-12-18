import { useState } from 'react'
import { Link } from 'react-router-dom'
import { PATHS } from '../../routes'
import { FOOTER_GROUPS } from '../../site/navigation'
import BrandLogo from '../BrandLogo'
import LinkButton from '../LinkButton'
import { Container } from './SiteBlocks'

/** The public website's footer: the brand with a way in, a line about it, and links to every public page. */
export default function SiteFooter() {
  const [year] = useState(() => new Date().getFullYear())

  return (
    <footer className="border-t border-line bg-surface">
      <Container className="pt-20 pb-10 phone:pt-14">
        <div className="grid grid-cols-[1.5fr_repeat(4,1fr)] gap-x-8 gap-y-12 tablet:grid-cols-3 phone:grid-cols-2">
          <div className="tablet:col-span-3 phone:col-span-2">
            <Link to={PATHS.landing} aria-label="CaseDira home" className="inline-block rounded-lg text-brand">
              <BrandLogo variant="inline" />
            </Link>
            <p className="mt-5 max-w-[320px] text-[15px] text-pretty text-ink/70">
              Case management for community paralegals: every matter, deadline and document in one organised place.
            </p>
            <div className="mt-6 flex flex-wrap gap-2.5">
              <LinkButton to={PATHS.submit} variant="secondary">
                Submit a case
              </LinkButton>
              <LinkButton to={PATHS.login} variant="ghost">
                Staff sign in
              </LinkButton>
            </div>
          </div>

          {FOOTER_GROUPS.map((group) => (
            <nav key={group.title} aria-label={group.title}>
              <h2 className="text-[15px]">{group.title}</h2>
              <ul className="mt-5 space-y-3.5">
                {group.links.map((link) => (
                  <li key={link.to}>
                    <Link to={link.to} className="text-[15px] text-ink/65 transition-colors duration-150 hover:text-brand">
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          ))}
        </div>

        <div className="mt-16 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-7 text-sm text-ink/60">
          <p>© {year} CaseDira</p>
          <p className="flex gap-6">
            <Link to={PATHS.privacy} className="transition-colors hover:text-brand">
              Privacy
            </Link>
            <Link to={PATHS.terms} className="transition-colors hover:text-brand">
              Terms
            </Link>
          </p>
        </div>
      </Container>
    </footer>
  )
}
