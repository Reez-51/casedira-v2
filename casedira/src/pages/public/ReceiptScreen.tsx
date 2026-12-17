import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import Button from '../../component/Button'
import { CheckField } from './Controls'
import CopyButton from './CopyButton'

/**
 * What a person sees after a form was accepted: the REFERENCE and the ACCESS CODE the server
 * returned, once. The server keeps only a hash of the code, so it cannot be shown again: this screen
 * says so, asks the person to save both, and warns before the tab is closed or reloaded. The code is
 * only ever in this component's props: never in the URL, in storage, or in the console.
 */
export default function ReceiptScreen({
  title,
  intro,
  reference,
  accessCode,
  notice,
  checkPath,
  checkLabel,
  anotherLabel,
  onAnother,
}: {
  title: string
  intro: string
  reference: string
  accessCode: string
  /** The server's own sentence for the person (`notice`). */
  notice: string
  /** The status page, and what to call it. */
  checkPath: string
  checkLabel: string
  anotherLabel: string
  onAnother: () => void
}) {
  const [saved, setSaved] = useState(false)
  const heading = useRef<HTMLHeadingElement>(null)

  // Move to the confirmation so a screen reader announces it, and the top of the page is in view.
  useEffect(() => {
    heading.current?.focus()
  }, [])

  // Until the person says they saved it, closing or reloading the tab loses the access code for good.
  useEffect(() => {
    if (saved) return
    const warn = (event: BeforeUnloadEvent) => event.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [saved])

  return (
    <div className="space-y-6">
      <div>
        <h1 ref={heading} tabIndex={-1} className="text-[28px] outline-none phone:text-[24px]">
          {title}
        </h1>
        <p className="mt-2 text-mute">{intro}</p>
      </div>

      <div role="alert" className="rounded-[14px] border border-warn/50 bg-warn-soft px-4 py-3">
        <p className="font-semibold">Write these down now.</p>
        <p className="mt-1 text-sm">
          You need both to check on it later. The access code is shown only this once and cannot be
          shown again.
        </p>
      </div>

      <dl className="space-y-4 rounded-[14px] border border-line p-5 phone:p-4">
        <div>
          <dt className="text-sm text-mute">Reference</dt>
          <dd className="mt-1 flex flex-wrap items-center gap-3">
            <code className="rounded-[10px] bg-soft px-3 py-2 text-xl font-semibold tracking-wide break-all select-all">
              {reference}
            </code>
            <CopyButton value={reference} label="the reference" />
          </dd>
        </div>
        <div>
          <dt className="text-sm text-mute">Access code</dt>
          <dd className="mt-1 flex flex-wrap items-center gap-3">
            <code className="rounded-[10px] bg-soft px-3 py-2 text-xl font-semibold tracking-wide break-all select-all">
              {accessCode}
            </code>
            <CopyButton value={accessCode} label="the access code" />
          </dd>
        </div>
      </dl>

      {notice && <p className="text-sm">{notice}</p>}

      <div className="space-y-3 rounded-[14px] border border-line p-5 phone:p-4">
        <CheckField id="receipt-saved" checked={saved} onChange={setSaved}>
          I have written down or copied both the reference and the access code.
        </CheckField>
        <div className="flex flex-wrap items-center gap-3">
          <Link to={checkPath} className="font-medium text-brand hover:underline">
            {checkLabel}
          </Link>
          <Button disabled={!saved} onClick={onAnother} title={saved ? undefined : 'Tick the box above first'}>
            {anotherLabel}
          </Button>
        </div>
      </div>
    </div>
  )
}
