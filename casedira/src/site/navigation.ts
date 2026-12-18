import { PATHS } from '../routes.ts'

/** A link to the landing page's "how would you like to start" section, from any page. */
export const GET_STARTED = { pathname: PATHS.landing, hash: '#get-started' } as const

export interface SiteLink {
  to: string
  label: string
}

/** The public website's main menu (the header; the footer repeats it). */
export const SITE_NAV: readonly SiteLink[] = [
  { to: PATHS.features, label: 'Features' },
  { to: PATHS.howItWorks, label: 'How it works' },
  { to: PATHS.about, label: 'About' },
  { to: PATHS.contact, label: 'Contact' },
]

export interface FooterGroup {
  title: string
  links: readonly SiteLink[]
}

/** Every link is a real page: the public website, the public forms, the legal pages and staff sign-in. */
export const FOOTER_GROUPS: readonly FooterGroup[] = [
  {
    title: 'CaseDira',
    links: [
      { to: PATHS.features, label: 'Features' },
      { to: PATHS.howItWorks, label: 'How it works' },
      { to: PATHS.about, label: 'About' },
      { to: PATHS.contact, label: 'Contact' },
    ],
  },
  {
    title: 'Get help',
    links: [
      { to: PATHS.submit, label: 'Submit a case' },
      { to: PATHS.submitStatus, label: 'Check on a submission' },
      { to: PATHS.apply, label: 'Apply as a paralegal' },
      { to: PATHS.applyStatus, label: 'Check on an application' },
    ],
  },
  {
    title: 'Legal',
    links: [
      { to: PATHS.privacy, label: 'Privacy policy' },
      { to: PATHS.terms, label: 'Terms and conditions' },
    ],
  },
  {
    title: 'Staff',
    links: [{ to: PATHS.login, label: 'Staff sign in' }],
  },
]
