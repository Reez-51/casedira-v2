import { useState, type FormEvent, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { api } from '../api'
import Avatar from '../component/Avatar'
import EmptyState from '../component/EmptyState'
import Pill from '../component/Pill'
import ProgressBar from '../component/ProgressBar'
import { PATHS } from '../routes'
import { useApp } from '../state/AppContext'
import { useCaseDrawer } from '../state/useCaseDrawer'
import { initials } from '../utils'

const CATS: [name: string, glyph: string][] = [
  ['All', '▦'],
  ['Land', '◩'],
  ['Water', '≈'],
  ['Inheritance', '✦'],
  ['Birth registration', '☺'],
  ['Family', '❖'],
  ['Labour', '⚒'],
]

// Gradient behind each card's initials, cycling by position.
const CARD_ART = [
  'bg-linear-135 from-[#111] to-primary',
  'bg-primary',
  'bg-linear-135 from-[#0a0a0a] to-[#2b3a3f]',
]

// Most urgent first: red, then amber, then everything else.
const urgency = (tone: string) => (tone === 'b' ? 0 : tone === 'w' ? 1 : 2)

const heroButton = 'rounded-xl bg-green-100 px-6 py-[11px] font-semibold text-green-900 hover:bg-white'

function SectionHeading({ children }: { children: ReactNode }) {
  return <h2 className="mt-[30px] mb-3.5 flex items-center text-[25px]">{children}</h2>
}

function ViewAll({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      className="ml-auto font-sans text-[15px] font-semibold text-brand"
      onClick={onClick}
    >
      View all
    </button>
  )
}

export default function Dashboard() {
  const {
    dash, cases, actions, lateActions, loading, cat, setCat, loc, q, queue, online,
    syncNow, showToast,
  } = useApp()
  const { open } = useCaseDrawer()
  const navigate = useNavigate()

  // The assistant's reply replaces the summary until the page is left.
  const [question, setQuestion] = useState('')
  const [answer, setAnswer] = useState<string | null>(null)

  async function onAsk(e: FormEvent) {
    e.preventDefault()
    const text = question.trim()
    if (!text) return
    if (!online) {
      setAnswer('The assistant needs signal. Try again when you are back online.')
      return
    }
    setAnswer('Thinking…')
    try {
      setAnswer((await api.ask(text)).answer)
    } catch (err) {
      setAnswer('Could not get an answer. ' + (err as Error).message)
    }
  }

  if (loading) {
    const shimmer =
      'mb-3.5 animate-shimmer rounded-[18px] bg-linear-to-r from-line via-soft to-line bg-[length:200%_100%]'
    return (
      <>
        <div className={`${shimmer} h-[120px]`} />
        <div className={`${shimmer} h-[300px]`} />
      </>
    )
  }

  const needle = q.toLowerCase()
  const rows = cases
    .filter(
      (c) =>
        (cat === 'All' || c.cat === cat) &&
        (loc === 'All areas' || c.community === loc) &&
        (c.id + c.client + c.issue + c.community).toLowerCase().includes(needle),
    )
    .sort((a, b) => urgency(a.tone) - urgency(b.tone))

  const top = lateActions[0]
  const pending = queue.filter((o) => o.state === 'pending').length
  const failed = queue.filter((o) => o.state === 'failed').length

  return (
    <>
      <div className="mt-[26px] mb-5 flex items-center">
        <h1 className="mr-auto text-[34px] phone:text-[26px]">Dashboard</h1>
        <button
          type="button"
          className="rounded-[14px] bg-linear-to-b from-primary-2 to-primary px-[38px] py-3.5 font-semibold text-white shadow-[0_8px_20px_rgba(20,83,45,0.35)]"
          onClick={() => showToast('New case form opens here')}
        >
          New case
        </button>
      </div>

      {(!online || pending > 0 || failed > 0) && (
        <div className="mb-4 flex flex-wrap items-center gap-3 rounded-[14px] border border-warn/40 bg-warn-soft px-4 py-2.5 text-sm text-warn">
          {online ? (
            <>
              <span>
                {failed ? `${failed} item needs review. ` : ''}
                {pending ? `${pending} waiting to sync.` : ''}
              </span>
              <button
                type="button"
                className="ml-auto rounded-[10px] border border-warn/40 bg-surface px-3.5 py-1 text-ink"
                onClick={syncNow}
              >
                Sync now
              </button>
            </>
          ) : (
            <span>
              <b>You are offline.</b> Your cases are saved on this device. Follow-ups you write are
              queued and sent automatically when signal returns.
            </span>
          )}
        </div>
      )}

      <div className="grid grid-cols-[minmax(0,1fr)_340px] items-start gap-5 tablet:grid-cols-1">
        <section className="flex min-h-[300px] flex-col justify-end gap-1.5 overflow-hidden rounded-[22px] bg-hero p-[30px] text-white">
          <h2 className="text-[30px]">
            {lateActions.length
              ? `${lateActions.length} ${lateActions.length > 1 ? 'cases need' : 'case needs'} you today`
              : 'You are all caught up'}
          </h2>
          <p className="max-w-[560px] text-white/85">{answer ?? dash.summary}</p>
          <div className="mt-2 flex flex-wrap items-end gap-3">
            {top && (
              <button type="button" className={heroButton} onClick={() => open(top.caseId)}>
                Open urgent case
              </button>
            )}
            <form className="flex min-w-[240px] flex-1 gap-1.5" onSubmit={onAsk}>
              <input
                className="min-w-0 flex-1 rounded-xl border border-white/30 bg-black/35 px-3.5 py-2.5 text-white placeholder:text-white/60"
                placeholder="Ask the assistant about your cases"
                aria-label="Ask the assistant"
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
              />
              <button className={heroButton}>Ask</button>
            </form>
          </div>
        </section>

        <section className="px-1 py-1.5">
          <h2 className="mb-3 flex items-center text-2xl">
            My pending follow-ups <ViewAll onClick={() => navigate(PATHS.followUps)} />
          </h2>
          {actions.length ? (
            actions.map((a) => {
              const client = cases.find((c) => c.id === a.caseId)?.client ?? 'Case'
              return (
                <button
                  type="button"
                  className="mb-2.5 flex w-full items-center gap-3 rounded-[14px] border border-line bg-surface px-3 py-2.5 text-left shadow-[0_2px_10px_rgba(0,0,0,0.04)] hover:border-brand"
                  key={a.id}
                  onClick={() => open(a.caseId)}
                >
                  <Avatar size="md">{initials(client)}</Avatar>
                  <span>
                    <b>{a.label}</b>
                    <small className="block text-mute">
                      {client} | {a.late ? 'Overdue' : `${a.progress}% done`}
                    </small>
                  </span>
                  <span className="ml-auto text-xl text-mute">›</span>
                </button>
              )
            })
          ) : (
            <EmptyState>No pending follow-ups. You are all caught up.</EmptyState>
          )}
        </section>
      </div>

      <SectionHeading>Case categories</SectionHeading>
      <div className="flex flex-wrap gap-3">
        {CATS.map(([name, glyph]) => (
          <button
            type="button"
            className="flex items-center gap-2 rounded-full border border-mute/50 bg-surface px-[22px] py-2.5 hover:border-brand aria-pressed:border-primary aria-pressed:bg-primary aria-pressed:font-semibold aria-pressed:text-white"
            key={name}
            aria-pressed={cat === name}
            onClick={() => setCat(name)}
          >
            <span aria-hidden="true">{glyph}</span>
            {name}
          </button>
        ))}
      </div>

      <SectionHeading>
        Your caseload <ViewAll onClick={() => setCat('All')} />
      </SectionHeading>
      <div className="grid grid-cols-[repeat(auto-fill,minmax(210px,1fr))] gap-4">
        {rows.length ? (
          rows.map((c, i) => (
            <article
              className="rounded-[18px] border border-line bg-surface p-2 shadow-[0_4px_16px_rgba(0,0,0,0.05)]"
              key={c.id}
            >
              <div
                className={`relative grid h-[130px] place-items-center rounded-[14px] font-display text-[44px]/tight font-bold text-white/55 ${CARD_ART[i % 3]}`}
              >
                {initials(c.client)}
                <Pill tone={c.tone} className="absolute top-2 left-2">
                  {c.status}
                </Pill>
              </div>
              <div className="px-1.5 pt-3 pb-1">
                <h3 className="text-lg">{c.client}</h3>
                <p className="mt-0.5 mb-2 text-sm text-mute">
                  {c.issue} | {c.community}
                </p>
                <ProgressBar value={c.progress} late={c.tone === 'b'} />
                <small className="text-mute">{c.progress}% complete</small>
                {queue.some((o) => o.caseId === c.id) && (
                  <>
                    {' '}
                    <Pill tone="q">Waiting to sync</Pill>
                  </>
                )}
                <button
                  type="button"
                  className="mt-2.5 w-full rounded-lg bg-soft p-[9px] font-medium hover:bg-primary hover:text-white"
                  onClick={() => open(c.id)}
                >
                  View case ›
                </button>
              </div>
            </article>
          ))
        ) : (
          <EmptyState className="col-span-full">
            No cases match. Clear the search or choose another category.
          </EmptyState>
        )}
      </div>
    </>
  )
}
