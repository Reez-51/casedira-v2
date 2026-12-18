import { resolveSiteConfig } from './resolveSiteConfig.ts'

/** The one place the website's contact details are read from the environment (see resolveSiteConfig.ts). */
const env = import.meta.env
const resolved = resolveSiteConfig({
  VITE_CONTACT_EMAIL: env.VITE_CONTACT_EMAIL,
  VITE_CONTACT_PHONE: env.VITE_CONTACT_PHONE,
  VITE_CONTACT_ADDRESS: env.VITE_CONTACT_ADDRESS,
})

for (const issue of resolved.issues) console.warn(`[CaseDira config] ${issue}`)

export const SITE = resolved
