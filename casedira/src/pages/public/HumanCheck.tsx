import { Turnstile } from '@marsidev/react-turnstile'
import { TURNSTILE_SITE_KEY } from '../../http'
import type { HumanCheckControl } from './useHumanCheck'

/**
 * The Turnstile widget and what it is doing, in words. `onCard` is for the white sign-in card
 * (forgot password), which does not follow the theme.
 */
export default function HumanCheck({ check, onCard = false }: { check: HumanCheckControl; onCard?: boolean }) {
  const text = onCard ? 'text-gray-500' : 'text-mute'
  const link = onCard ? 'text-primary' : 'text-brand'

  return (
    <div>
      <div className="min-w-0 overflow-hidden">
        <Turnstile
          ref={(instance) => check.attach(instance)}
          siteKey={TURNSTILE_SITE_KEY}
          options={{ size: 'flexible', theme: onCard ? 'light' : 'auto' }}
          onSuccess={check.onSuccess}
          onExpire={check.onExpire}
          onTimeout={check.onExpire}
          onError={check.onError}
          onUnsupported={check.onError}
          scriptOptions={{ onError: check.onError }}
        />
      </div>
      <p role="status" className={`mt-2 text-xs ${text}`}>
        {check.state === 'checking' && 'Running a quick security check…'}
        {check.state === 'ready' && 'Security check passed.'}
        {check.state === 'failed' && (
          <>
            The security check could not run. Check your connection.{' '}
            <button type="button" onClick={check.retry} className={`font-semibold underline ${link}`}>
              Try the check again
            </button>
            . If you send without it, the server may refuse.
          </>
        )}
      </p>
    </div>
  )
}
