/**
 * Turns the build's environment variables into the API configuration, and says what is wrong
 * with it. Pure (no `import.meta`, no imports), so the unit tests run it as is; `config.ts` feeds
 * it the real environment.
 *
 * Variables (all `VITE_*`, baked into the bundle at BUILD time, so a change needs a new build):
 *   VITE_API_BASE_URL        where the API lives, e.g. https://host/api/v1. Default: the Railway server.
 *   VITE_TURNSTILE_SITE_KEY  Cloudflare Turnstile site key (public by design) for the public forms.
 * Nothing secret belongs in a VITE_ variable: everything in the bundle is readable by anyone.
 */

/** The Railway deployment of the API. The documented paths all live under `/api/v1`. */
export const RAILWAY_API_BASE = 'https://csd-server-production.up.railway.app/api/v1'

/** Fallback site key. Turnstile keys are bound to a list of hostnames in the Cloudflare dashboard. */
export const DEFAULT_TURNSTILE_SITE_KEY = '0x4AAAAAAGvNo7It_iHzOJq7'

export interface EnvInput {
  VITE_API_BASE_URL?: string
  VITE_TURNSTILE_SITE_KEY?: string
  /** Left over from the removed mock backend. It does nothing now; setting it is reported. */
  VITE_USE_MOCK?: string
}

export interface ConfigIssue {
  level: 'error' | 'warning'
  message: string
}

export interface ResolvedConfig {
  /** Absolute (`https://host/api/v1`) or a path (`/api/v1`, for a same-origin proxy). No trailing slash. */
  apiBaseUrl: string
  turnstileSiteKey: string
  issues: ConfigIssue[]
}

/** Trim, and drop the trailing slashes so `base + '/cases'` is always one slash. */
export function normalizeBaseUrl(raw: string | undefined): string {
  return (raw ?? '').trim().replace(/\/+$/, '')
}

export function resolveConfig(env: EnvInput, mode: { production: boolean }): ResolvedConfig {
  const issues: ConfigIssue[] = []
  const given = normalizeBaseUrl(env.VITE_API_BASE_URL)
  const apiBaseUrl = given || RAILWAY_API_BASE

  const absolute = /^https?:\/\//i.test(apiBaseUrl)
  const relative = apiBaseUrl.startsWith('/') && !apiBaseUrl.startsWith('//')

  if (!absolute && !relative) {
    issues.push({
      level: 'error',
      message: `VITE_API_BASE_URL "${apiBaseUrl}" is neither an absolute URL (https://host/api/v1) nor a path (/api/v1).`,
    })
  } else if (absolute) {
    let url: URL | null = null
    try {
      url = new URL(apiBaseUrl)
    } catch {
      issues.push({ level: 'error', message: `VITE_API_BASE_URL "${apiBaseUrl}" is not a valid URL.` })
    }
    if (url) {
      if (mode.production && url.protocol !== 'https:') {
        issues.push({
          level: 'error',
          message:
            'In production the API address must be https: a page served over https cannot call an http API (blocked as mixed content).',
        })
      }
      if (url.pathname === '' || url.pathname === '/') {
        issues.push({
          level: 'warning',
          message: 'VITE_API_BASE_URL has no path. The API routes live under /api/v1, so calls will 404.',
        })
      }
    }
  } else if (mode.production) {
    issues.push({
      level: 'warning',
      message:
        'The API address is a path, so calls go to the website itself. That only works if the host rewrites it to the API server (for Vercel, a rewrite in vercel.json); otherwise every call returns the web page instead of data.',
    })
  }

  const turnstileSiteKey = (env.VITE_TURNSTILE_SITE_KEY ?? '').trim() || DEFAULT_TURNSTILE_SITE_KEY
  if (mode.production && turnstileSiteKey === DEFAULT_TURNSTILE_SITE_KEY) {
    issues.push({
      level: 'warning',
      message:
        'The built-in Turnstile site key is in use. Set VITE_TURNSTILE_SITE_KEY, and make sure the key allows this site\'s hostname in Cloudflare, or the public forms fail their CAPTCHA.',
    })
  }

  if (env.VITE_USE_MOCK === 'true') {
    issues.push({
      level: 'warning',
      message: 'VITE_USE_MOCK has no effect: the mock backend was removed and the app always calls the API.',
    })
  }

  return { apiBaseUrl, turnstileSiteKey, issues }
}
