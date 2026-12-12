import { useEffect, useState } from 'react'
import { api, type Case } from '../api'
import { useApp } from '../state/AppContext'
import { useCaseDrawer } from '../state/useCaseDrawer'
import Button from './Button'
import Pill from './Pill'
import ProgressBar from './ProgressBar'

export default function CaseDrawer() {
  const { caseId, close } = useCaseDrawer()
  const { cases, queue, drafts, setDraft, clearDraft, online, enqueue, removeOp, showToast } =
    useApp()

  const selected = cases.find((c) => c.id === caseId) ?? null

  // Keep showing the last case while the drawer slides shut, instead of going blank.
  const [last, setLast] = useState<Case | null>(null)
  if (selected && selected !== last) setLast(selected)
  const c = selected ?? last

  const [drafting, setDrafting] = useState(false)

  // Esc closes the drawer.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [close])

  const draft = c ? drafts[c.id] : undefined
  const ops = c ? queue.filter((o) => o.caseId === c.id) : []

  async function onDraft() {
    if (!c) return
    if (!online) {
      setDraft(c.id, draft ?? '')
      showToast('AI drafting needs signal. Write it yourself and it will be queued.')
      return
    }
    setDrafting(true)
    try {
      setDraft(c.id, (await api.draft(c.id, 'en')).text)
    } catch (err) {
      showToast('Could not complete that. ' + (err as Error).message)
    } finally {
      setDrafting(false)
    }
  }

  async function onSave() {
    if (!c) return
    const id = c.id
    const text = draft ?? ''
    clearDraft(id)
    if (online) {
      try {
        await api.saveFollowup(id, text)
        showToast('Follow-up sent')
      } catch {
        enqueue({ type: 'followup', caseId: id, payload: { text } })
        showToast('No signal. Saved to send later.')
      }
    } else {
      enqueue({ type: 'followup', caseId: id, payload: { text } })
      showToast('Offline. Saved to send when signal returns.')
    }
  }

  return (
    <aside
      className={`fixed inset-y-0 right-0 z-20 w-[min(480px,100%)] overflow-auto border-l border-line bg-surface p-[22px] pt-[calc(22px+env(safe-area-inset-top,0px))] transition-transform duration-[220ms] ${
        selected ? 'translate-x-0 shadow-[-12px_0_32px_rgba(0,0,0,0.25)]' : 'translate-x-full'
      }`}
      aria-label="Case details"
      aria-hidden={!selected}
      inert={!selected}
    >
      {c && (
        <>
          <Button onClick={close}>Close</Button>
          <h2 className="my-2 text-2xl">{c.client}</h2>
          <div>
            <Pill tone={c.tone} className="border border-line">
              {c.status}
            </Pill>{' '}
            <span className="text-mute">
              {c.id} · {c.issue} · {c.community}
            </span>
          </div>
          <ProgressBar value={c.progress} className="mt-3.5" />
          <small className="block text-mute">
            {c.progress}% complete. Stage: {c.stage}
          </small>

          <h3 className="mt-[18px] text-[17px]">History</h3>
          <ul className="my-3.5 border-l-2 border-line">
            {c.timeline.map((t, i) => (
              <li
                key={i}
                className="relative pb-3.5 pl-4 before:absolute before:top-1.5 before:-left-1.5 before:size-2.5 before:rounded-full before:bg-brand"
              >
                {t.t}
                <small className="block text-mute">{t.d}</small>
              </li>
            ))}
          </ul>

          {ops.length > 0 && (
            <>
              <h3 className="text-[17px]">Waiting to sync</h3>
              {ops.map((o) => (
                <div className="flex items-center gap-2 border-b border-line py-2 text-sm" key={o.id}>
                  <Pill tone={o.state === 'failed' ? 'b' : 'q'}>
                    {o.state === 'failed' ? 'Needs review' : 'Queued'}
                  </Pill>
                  <span>
                    {o.payload.text.slice(0, 44)}…{o.reason ? ` (${o.reason})` : ''}
                  </span>
                  <Button size="sm" className="ml-auto" onClick={() => removeOp(o.id)}>
                    Remove
                  </Button>
                </div>
              ))}
            </>
          )}

          <div className="my-3 flex flex-wrap gap-2">
            <Button variant="primary" disabled={drafting} onClick={onDraft}>
              {drafting
                ? 'Drafting…'
                : draft !== undefined
                  ? 'Redraft follow-up'
                  : 'Draft follow-up with AI'}
            </Button>
          </div>

          {draft !== undefined && (
            <>
              <textarea
                className="min-h-[140px] w-full rounded-[10px] border border-line bg-soft p-2.5"
                aria-label="Follow-up text"
                value={draft}
                onChange={(e) => setDraft(c.id, e.target.value)}
              />
              <div className="my-3 flex flex-wrap gap-2">
                <Button variant="accent" onClick={onSave}>
                  Save and send
                </Button>
                <Button onClick={() => clearDraft(c.id)}>Discard</Button>
              </div>
            </>
          )}
        </>
      )}
    </aside>
  )
}
