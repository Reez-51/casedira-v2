import { useId, useState } from 'react'
import Button from '../../../component/Button'

/**
 * Text the API marks "sensitive" (`safety_details`, `prior_actions`): who is at risk, what was reported
 * to whom. Anyone who may see the case may read it, but it is not put on the screen until the person
 * asks, because these pages are opened in shared places (a community office, a borrowed phone).
 * Plain text only, never in a tooltip, a title or the console. The reveal is not remembered: leaving
 * the page hides it again.
 */
export default function CaseSensitiveText({ label, text }: { label: string; text: string | null }) {
  const [shown, setShown] = useState(false)
  const id = useId()

  if (!text) return <span className="text-mute">Not recorded</span>

  return (
    <div>
      {shown ? (
        <p id={id} className="rounded-[10px] border border-line bg-soft px-3 py-2 whitespace-pre-wrap">
          {text}
        </p>
      ) : (
        <p id={id} className="text-mute">
          Sensitive. Hidden until you choose to show it.
        </p>
      )}
      <Button size="sm" className="mt-2" aria-expanded={shown} aria-controls={id} onClick={() => setShown((v) => !v)}>
        {shown ? `Hide ${label}` : `Show ${label}`}
      </Button>
    </div>
  )
}
