import { useEffect, useRef } from 'react'
import { SuccessNotice } from '../../../component/feedback/StateViews'

/**
 * What just happened, in words ("Marked done: ...", "Added ..."). The row it is about often leaves the
 * list (a task that was completed, a party that was removed), taking the keyboard focus with it, so
 * the message takes the focus: the person is told, and carries on from there.
 */
export default function CaseNotice({ message }: { message: string }) {
  const box = useRef<HTMLDivElement>(null)

  useEffect(() => {
    box.current?.focus()
  }, [message])

  return (
    <div ref={box} tabIndex={-1} className="outline-none">
      <SuccessNotice>{message}</SuccessNotice>
    </div>
  )
}
