import { resolveConfig } from './resolveConfig.ts'

/**
 * The one place the API configuration is read from the environment. Everything that needs the API
 * address or the Turnstile key imports it from here (see resolveConfig.ts for the variables).
 */
const env = import.meta.env
const resolved = resolveConfig(
  {
    VITE_API_BASE_URL: env.VITE_API_BASE_URL,
    VITE_TURNSTILE_SITE_KEY: env.VITE_TURNSTILE_SITE_KEY,
    VITE_USE_MOCK: env.VITE_USE_MOCK,
  },
  { production: env.PROD },
)

export const API_BASE_URL = resolved.apiBaseUrl
export const TURNSTILE_SITE_KEY = resolved.turnstileSiteKey
export const CONFIG_ISSUES = resolved.issues
