import { useEffect, type ReactNode } from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import SiteFooter from './SiteFooter'
import SiteHeader from './SiteHeader'

/** The element a `#hash` names, or null (no hash, no such element, or a malformed % sequence in it). */
function targetOf(hash: string): HTMLElement | null {
  try {
    const id = decodeURIComponent(hash.replace(/^#/, ''))
    return id ? document.getElementById(id) : null
  } catch {
    return null
  }
}

/**
 * Moves the page like a website does: to the top on a new page, or to the section a `#hash` names
 * (`/#get-started`). A hash that names nothing on the page (an emailed `#token=`) is left alone, and
 * nothing here ever reads or logs it. Smooth scrolling is skipped for people who asked for less motion.
 */
function ScrollManager() {
  const { pathname, hash } = useLocation()

  useEffect(() => {
    const target = targetOf(hash)
    if (target) {
      const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
      target.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' })
    } else if (!hash) {
      window.scrollTo(0, 0)
    }
  }, [pathname, hash])

  return null
}

/**
 * The frame of the public website: a skip link, the sticky header, the page, the footer, edge to edge. A layout route
 * renders its <Outlet />; the 404 page (not inside any route group) passes `children`.
 */
export default function SiteLayout({ children }: { children?: ReactNode }) {
  // The staff shell frames the page in a grey canvas with a 20px margin; this site runs edge to edge.
  // The attribute (see index.css) is set only while the site is on screen.
  useEffect(() => {
    document.body.dataset.frame = 'none'
    return () => {
      delete document.body.dataset.frame
    }
  }, [])

  return (
    <div className="flex min-h-screen flex-col bg-surface text-ink">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-lg focus:bg-primary focus:px-4 focus:py-2 focus:text-white"
      >
        Skip to the content
      </a>
      <ScrollManager />
      <SiteHeader />
      <main id="main" className="flex-1">
        {children ?? <Outlet />}
      </main>
      <SiteFooter />
    </div>
  )
}
