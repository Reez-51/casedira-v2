import { useEffect, useRef, useState } from 'react'
import { useLocation } from 'react-router-dom'
import Button from '../../component/Button'
import { SuccessNotice } from '../../component/feedback/StateViews'
import { useApp } from '../../state/AppContext'
import { useCan } from '../../state/useCan'
import { justOpenedFrom } from './caseNavState'
import { useCaseContext } from './caseContext'
import CaseAssignmentsPanel from './overview/CaseAssignmentsPanel'
import CaseDetailsView from './overview/CaseDetailsView'
import CaseEditForm from './overview/CaseEditForm'
import CaseStagePanel from './overview/CaseStagePanel'

type Panel = 'none' | 'edit' | 'stage'

/**
 * `/cases/:caseId`: the case in full. The case itself is loaded once by `CaseLayout`; this page shows it
 * and offers the three changes the API documents: its details and its stage (`PATCH /cases/{id}`, which
 * needs `edit_cases` and a case the person may edit) and who works on it (`PUT .../assignments`, which
 * needs `assign_cases`). A hidden button is a convenience: the server decides, and its refusal is shown.
 */
export default function CaseOverviewPage() {
  const { caseRecord: c, reload, refreshing } = useCaseContext()
  const { user, refreshCases } = useApp()
  const can = useCan()
  const location = useLocation()

  const [panel, setPanel] = useState<Panel>('none')
  const [notice, setNotice] = useState('')
  const noticeRef = useRef<HTMLDivElement>(null)

  const myId = user?.id ?? null
  const assignedToMe = myId !== null && c.assignees.some((a) => a.id === myId)
  const seesAll = can({ all: ['view_all_cases'] })
  // "Needs edit_cases and a case you may edit: every case with view_all_cases, otherwise only one you are assigned to."
  const mayEdit = can({ all: ['edit_cases'] }) && (seesAll || assignedToMe)
  const mayAssign = can({ all: ['assign_cases'] })
  const maySeeSubmission = can({ any: ['view_case_submissions', 'manage_case_submissions'] })

  const justOpened = justOpenedFrom(location.state) && c.assignees.length === 0

  // After a save the form is gone and so is the button that had focus: say what happened and put focus on it.
  useEffect(() => {
    if (notice) noticeRef.current?.focus()
  }, [notice])

  function saved(message: string) {
    setPanel('none')
    setNotice(message)
    reload() // the case on screen is the old one until this lands (`refreshing`)
    void refreshCases() // the dashboard's list and counts follow the change
  }

  return (
    <div aria-busy={refreshing} className={`space-y-5 transition-opacity ${refreshing ? 'opacity-60' : ''}`}>
      {notice ? (
        <div ref={noticeRef} tabIndex={-1} className="outline-none">
          <SuccessNotice>{notice}</SuccessNotice>
        </div>
      ) : (
        justOpened && (
          <SuccessNotice>
            <b>The case is open.</b> Nobody is assigned yet
            {mayAssign ? ': choose who works on it below.' : '.'}
          </SuccessNotice>
        )
      )}

      {mayEdit && panel === 'none' && (
        <div className="flex flex-wrap gap-2">
          <Button
            onClick={() => {
              setNotice('')
              setPanel('edit')
            }}
          >
            Edit the case
          </Button>
          <Button
            onClick={() => {
              setNotice('')
              setPanel('stage')
            }}
          >
            Change stage
          </Button>
        </div>
      )}

      {panel === 'edit' && <CaseEditForm caseRecord={c} onSaved={saved} onCancel={() => setPanel('none')} />}
      {panel === 'stage' && <CaseStagePanel caseRecord={c} onSaved={saved} onCancel={() => setPanel('none')} />}
      {panel !== 'edit' && <CaseDetailsView caseRecord={c} maySeeSubmission={maySeeSubmission} />}

      <CaseAssignmentsPanel
        caseRecord={c}
        canAssign={mayAssign}
        canListStaff={can({ all: ['view_staff'] })}
        myId={myId}
        seesOnlyAssigned={!seesAll}
        onSaved={saved}
      />
    </div>
  )
}
