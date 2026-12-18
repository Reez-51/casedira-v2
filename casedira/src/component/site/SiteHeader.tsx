import { Menu, X } from 'lucide-react'
import { useState } from 'react'
import { Link, NavLink } from 'react-router-dom'
import { useDocumentEvent } from '../../hooks/useDocumentEvent'
import { PATHS } from '../../routes'
import { GET_STARTED, SITE_NAV } from '../../site/navigation'
import { useApp } from '../../state/AppContext'
import BrandLogo from '../BrandLogo'
import LinkButton from '../LinkButton'

const linkClass =
  'rounded-full px-4 py-2 text-[15px] font-medium text-ink/75 transition-colors duration-150 hover:bg-soft hover:text-ink aria-[current=page]:bg-brand-soft aria-[current=page]:text-brand'

/**
 * The public website's header. It stays at the top of the window while the page scrolls (the logo with it):
 * clear over the hero's wash, then frosted glass with a hairline once the page has moved. Wide screens get
 * the menu centred in the bar; under 860px a button opens it as a panel under the bar. The page you are on
 * is marked with `aria-current` (NavLink sets it), which is what the styling reads.
 *
 * Signed-in staff see "Dashboard" in place of "Sign in" and "Get started": these pages are open to everyone.
 */
export default function SiteHeader() {
  const { authenticated, authLoading } = useApp()
  const [open, setOpen] = useState(false)
  const [scrolled, setScrolled] = useState(() => window.scrollY > 8)

  // Escape closes the panel; following a link closes it (below), so it never stays open on the next page.
  useDocumentEvent(
    'keydown',
    (e) => {
      if (e.key === 'Escape') setOpen(false)
    },
    open,
  )
  useDocumentEvent('scroll', () => setScrolled(window.scrollY > 8))
  const close = () => setOpen(false)

  const actions = authLoading ? null : authenticated ? (
    <LinkButton to={PATHS.dashboard} onClick={close}>
      Dashboard
    </LinkButton>
  ) : (
    <>
      <LinkButton to={PATHS.login} variant="secondary" onClick={close}>
        Sign in
      </LinkButton>
      <LinkButton to={GET_STARTED} onClick={close}>
        Get started
      </LinkButton>
    </>
  )

  const solid = scrolled || open

  return (
    <header
      className={`sticky top-0 z-40 border-b transition-colors duration-300 ${
        solid ? 'border-line bg-surface/80 backdrop-blur-xl' : 'border-transparent'
      }`}
    >
      <div className="mx-auto grid h-[72px] w-full max-w-[1180px] grid-cols-[1fr_auto_1fr] items-center gap-4 px-6 phone:flex phone:px-5">
        <Link to={PATHS.landing} aria-label="CaseDira home" onClick={close} className="justify-self-start rounded-lg text-brand">
          <BrandLogo variant="inline" />
        </Link>

        <nav aria-label="Main" className="flex items-center gap-1 phone:hidden">
          {SITE_NAV.map((item) => (
            <NavLink key={item.to} to={item.to} className={linkClass}>
              {item.label}
            </NavLink>
          ))}
        </nav>

        <div className="flex items-center justify-end gap-2.5 phone:hidden">{actions}</div>

        <button
          type="button"
          className="ml-auto hidden size-10 place-items-center rounded-xl border border-line bg-surface text-ink hover:border-brand phone:grid"
          aria-label={open ? 'Close menu' : 'Open menu'}
          aria-expanded={open}
          aria-controls="site-menu"
          onClick={() => setOpen((v) => !v)}
        >
          {open ? <X size={20} aria-hidden="true" /> : <Menu size={20} aria-hidden="true" />}
        </button>
      </div>

      {open && (
        <div id="site-menu" className="hidden border-t border-line bg-surface shadow-float phone:block">
          <nav aria-label="Site menu" className="mx-auto flex max-w-[1180px] flex-col gap-1 px-5 py-3">
            {SITE_NAV.map((item) => (
              <NavLink key={item.to} to={item.to} onClick={close} className={`${linkClass} rounded-xl py-3 text-base`}>
                {item.label}
              </NavLink>
            ))}
            <div className="mt-2 flex flex-col gap-2 border-t border-line pt-4 [&>a]:w-full">{actions}</div>
          </nav>
        </div>
      )}
    </header>
  )
}
