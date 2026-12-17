import Button from '../../../component/Button'
import { openFileLink } from '../../../http'
import { useAction } from '../../../hooks/useAction'
import type { CaseDocument } from '../../../services/caseDocuments'
import { caseDocumentsApi } from '../../../services/caseDocumentsApi'

/**
 * "Open": ask for a fresh link on the click (it lasts 5 minutes) and hand it straight to the browser.
 * The link is never kept: not in state, not in the address bar, not in a log. A failure is said under
 * the button (storage can be down: `503`).
 */
export default function DocumentOpenButton({ caseId, doc }: { caseId: string; doc: CaseDocument }) {
  const open = useAction(async () => {
    const link = await caseDocumentsApi.getLink(caseId, doc.id)
    openFileLink(link.url)
    return true as const
  })

  return (
    <div className="flex flex-col items-start gap-1">
      <Button size="sm" onClick={() => open.run()} disabled={open.pending} aria-label={`Open ${doc.originalName}`}>
        {open.pending ? 'Opening…' : 'Open'}
      </Button>
      {open.error && (
        <span role="alert" className="max-w-[16rem] text-xs text-bad">
          {open.error}
        </span>
      )}
    </div>
  )
}
