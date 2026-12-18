/**
 * The public website's contact details, read from the build's environment. Pure (no `import.meta`,
 * no imports) so the unit tests run it as is; `siteConfig.ts` feeds it the real environment.
 *
 * Why this exists: the API has NO endpoint for the organisation's contact details and none for a contact
 * form, and an address or phone number must never be invented. So they are configuration the organisation
 * sets. Nothing set = nothing shown, and the contact form says plainly that it cannot send yet.
 *
 *   VITE_CONTACT_EMAIL    the address the contact form's "open in your email app" link writes to
 *   VITE_CONTACT_PHONE    a phone number shown on the contact page (digits, spaces, + ( ) . -)
 *   VITE_CONTACT_ADDRESS  a postal / office address, one line
 * VITE_ variables are baked into the bundle at build time and are public: never put anything private here.
 */

export interface SiteConfig {
  contactEmail: string | null
  contactPhone: string | null
  contactAddress: string | null
  /** What was set but is not usable (so it is ignored), in words. */
  issues: string[]
}

export interface SiteEnv {
  VITE_CONTACT_EMAIL?: string
  VITE_CONTACT_PHONE?: string
  VITE_CONTACT_ADDRESS?: string
}

/**
 * Strict on purpose: the address ends up in a `mailto:` link, where `?`, `&` and `,` would add headers
 * or more recipients. A plain `name@domain.tld`, nothing else.
 */
const SAFE_EMAIL = /^[^\s@,;?&<>"'()[\]\\:%#]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+$/
const SAFE_PHONE = /^\+?[0-9][0-9\s().-]{4,28}$/

export function resolveSiteConfig(env: SiteEnv): SiteConfig {
  const issues: string[] = []

  let contactEmail: string | null = null
  const email = (env.VITE_CONTACT_EMAIL ?? '').trim()
  if (email) {
    if (email.length <= 254 && SAFE_EMAIL.test(email)) contactEmail = email
    else issues.push('VITE_CONTACT_EMAIL is not a plain email address (name@domain.tld), so it is ignored.')
  }

  let contactPhone: string | null = null
  const phone = (env.VITE_CONTACT_PHONE ?? '').trim()
  if (phone) {
    if (SAFE_PHONE.test(phone)) contactPhone = phone
    else issues.push('VITE_CONTACT_PHONE is not a phone number (digits, spaces, + ( ) . -), so it is ignored.')
  }

  // One line, no control characters, not absurdly long.
  const address = (env.VITE_CONTACT_ADDRESS ?? '')
    .replace(/\p{Cc}+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  let contactAddress: string | null = null
  if (address) {
    if (address.length <= 200) contactAddress = address
    else issues.push('VITE_CONTACT_ADDRESS is longer than 200 characters, so it is ignored.')
  }

  return { contactEmail, contactPhone, contactAddress, issues }
}

/** `tel:` wants digits (and a leading +) only. */
export function telHref(phone: string): string {
  return `tel:${phone.replace(/[^\d+]/g, '')}`
}
