import { useState } from 'react'
import { useParams } from 'react-router-dom'
import DataTable, { type Column } from '../../component/DataTable'
import EmptyState from '../../component/EmptyState'
import { ErrorState, LoadingState } from '../../component/feedback/StateViews'
import Button from '../../component/Button'
import Pill from '../../component/Pill'
import { DOCUMENT_KIND_LABELS, formatDuration } from '../../forms/document'
import { formatDateTime } from '../../format'
import { useResource } from '../../hooks/useResource'
import { formatBytes } from '../../http'
import type { CaseDocument } from '../../services/caseDocuments'
import { caseDocumentsApi } from '../../services/caseDocumentsApi'
import { useCaseWriteAccess } from './caseAccess/useCaseWriteAccess'
import DocumentOpenButton from './documents/DocumentOpenButton'
import DocumentRemovePanel from './documents/DocumentRemovePanel'
import DocumentUploadForm from './documents/DocumentUploadForm'
import CaseNotice from './shared/CaseNotice'

/** The reader (text extraction, transcripts) only matters when it is still working or gave up. */
function ExtractionNote({ doc }: { doc: CaseDocument }) {
  if (doc.extraction === 'pending') return <Pill tone="w">Text is being read</Pill>
  if (doc.extraction === 'failed') return <Pill tone="w">Text could not be read</Pill>
  return null
}

/**
 * `/cases/:caseId/documents`: the case's files. Anyone who may see the case reads and opens them (each
 * "Open" asks for a fresh 5-minute link on the click and never keeps it). Adding is for "a paralegal
 * assigned to the case, or a supervisor with edit_cases and view_all_cases"; removing (really: hiding,
 * with a reason) and seeing what was hidden are for that supervisor only. The server enforces all of it.
 */
export default function CaseDocumentsPage() {
  const { caseId = '' } = useParams()
  const { access, mayWrite, mayHideDocuments } = useCaseWriteAccess(caseId)

  const [showRemoved, setShowRemoved] = useState(false)
  // Only a supervisor who may curate documents is ever shown the hidden ones (the server refuses anybody else).
  const includeRemoved = showRemoved && mayHideDocuments
  const documents = useResource(`documents:${caseId}:${includeRemoved}`, (signal) =>
    caseDocumentsApi.list(caseId, { includeRemoved }, signal),
  )

  const [removing, setRemoving] = useState<CaseDocument | null>(null)
  const [notice, setNotice] = useState('')

  const columns: Column<CaseDocument>[] = [
    {
      key: 'name',
      header: 'Document',
      primary: true,
      cell: (doc) => (
        <div className="min-w-0">
          <p className="font-medium break-all">{doc.originalName}</p>
          {doc.description && <p className="mt-0.5 text-sm font-normal break-words text-mute">{doc.description}</p>}
          <div className="mt-1 flex flex-wrap gap-1.5">
            {doc.source === 'submission' && <Pill>Attached to the request</Pill>}
            {doc.removed && <Pill tone="b">Removed</Pill>}
            <ExtractionNote doc={doc} />
          </div>
          {doc.removed && (
            <p className="mt-1 text-sm font-normal break-words text-bad">
              Removed {formatDateTime(doc.removed.at)} by {doc.removed.by?.fullName ?? 'a supervisor'}: {doc.removed.reason}
            </p>
          )}
        </div>
      ),
    },
    {
      key: 'type',
      header: 'Type',
      className: 'whitespace-nowrap',
      cell: (doc) => [DOCUMENT_KIND_LABELS[doc.kind], formatBytes(doc.sizeBytes), formatDuration(doc.durationSeconds)].filter(Boolean).join(' · '),
    },
    {
      key: 'by',
      header: 'Added by',
      cell: (doc) => (doc.source === 'submission' ? 'The person who asked for help' : (doc.uploadedBy?.fullName ?? 'A colleague')),
    },
    { key: 'added', header: 'Added', className: 'whitespace-nowrap', cell: (doc) => formatDateTime(doc.createdAt) },
    {
      key: 'actions',
      header: 'Actions',
      cell: (doc) => (
        <div className="flex flex-wrap items-start gap-2">
          <DocumentOpenButton caseId={caseId} doc={doc} />
          {mayHideDocuments && !doc.removed && (
            <Button
              size="sm"
              onClick={() => {
                setNotice('')
                setRemoving(doc)
              }}
              aria-label={`Remove ${doc.originalName}`}
            >
              Remove
            </Button>
          )}
        </div>
      ),
    },
  ]

  return (
    <section aria-labelledby="documents-heading" className="space-y-4">
      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-0">
          <h2 id="documents-heading" className="text-[22px]">
            Documents
          </h2>
          <p className="mt-1 text-sm text-mute">Files for this case, including any the person who asked for help attached to their request.</p>
        </div>
        {mayHideDocuments && (
          <label className="ml-auto flex items-center gap-2 text-sm phone:ml-0">
            <input type="checkbox" checked={showRemoved} onChange={(e) => setShowRemoved(e.target.checked)} className="size-4 accent-primary" />
            Show removed documents
          </label>
        )}
      </div>

      {notice && <CaseNotice message={notice} />}

      {removing && (
        <DocumentRemovePanel
          caseId={caseId}
          doc={removing}
          onCancel={() => setRemoving(null)}
          onRemoved={(removed) => {
            setRemoving(null)
            setNotice(`“${removed.originalName}” was removed. Only supervisors who manage documents can still see it.`)
            documents.reload()
          }}
        />
      )}

      {documents.error && !documents.data && <ErrorState message={documents.error} onRetry={documents.reload} title="The documents could not be loaded" />}
      {!documents.data && !documents.error && <LoadingState label="Loading the documents…" />}

      {documents.data && (
        <>
          {documents.error && <ErrorState message={documents.error} onRetry={documents.reload} title="The list may be out of date" />}
          <DataTable
            caption="Documents of this case"
            columns={columns}
            rows={documents.data}
            rowKey={(doc) => doc.id}
            empty={
              <EmptyState>
                <p className="font-semibold text-ink">No documents yet</p>
                <p className="mt-1 text-sm">
                  {mayWrite ? 'Add the first one below: a lease, a letter, a photo, a voice note.' : 'When files are added to this case, they will be listed here.'}
                </p>
              </EmptyState>
            }
          />
        </>
      )}

      {access === 'denied' && (
        <p className="text-sm text-mute">You can open the documents. Only people assigned to this case, and supervisors who can edit every case, can add them.</p>
      )}

      {mayWrite && (
        <DocumentUploadForm
          caseId={caseId}
          onRegistered={(count) => {
            setNotice(`${count} ${count === 1 ? 'document was' : 'documents were'} added to the case.`)
            documents.reload()
          }}
        />
      )}
    </section>
  )
}
