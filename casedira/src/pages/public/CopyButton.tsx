import { Check, Copy } from 'lucide-react'
import { useState } from 'react'
import Button from '../../component/Button'

/**
 * Copies `value` to the clipboard and says whether it worked. The clipboard needs a secure page and
 * the browser's permission; when it refuses, the person is told to select the text by hand (the
 * text is always shown next to the button). `label` names the thing for a screen reader.
 */
export default function CopyButton({ value, label }: { value: string; label: string }) {
  const [state, setState] = useState<'idle' | 'copied' | 'failed'>('idle')

  async function copy() {
    try {
      await navigator.clipboard.writeText(value)
      setState('copied')
    } catch {
      setState('failed')
    }
    setTimeout(() => setState('idle'), 4000)
  }

  return (
    <span className="inline-flex items-center gap-2">
      <Button onClick={copy} aria-label={`Copy ${label}`}>
        {state === 'copied' ? (
          <Check size={14} aria-hidden="true" className="mr-1.5 inline" />
        ) : (
          <Copy size={14} aria-hidden="true" className="mr-1.5 inline" />
        )}
        {state === 'copied' ? 'Copied' : 'Copy'}
      </Button>
      <span role="status" className="text-xs text-mute">
        {state === 'failed' && 'Could not copy. Select the text and copy it yourself.'}
      </span>
    </span>
  )
}
