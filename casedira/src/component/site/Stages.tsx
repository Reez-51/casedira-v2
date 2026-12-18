import { Check, FilePlus2, KeyRound, Paperclip, Search } from 'lucide-react'
import type { ReactNode } from 'react'
import type { Permission } from '../../permissions'
import { permissionLabel } from '../../permissionLabels'
import { CASE_SECTIONS } from '../../routes'

/*
 * The pictures beside the landing page's three stories: small, drawn product moments on a soft "stage".
 * Decorative (`aria-hidden`): the story's own words say everything they show. They use real wording from the
 * app (the case sections, the permission names, the two public checks) and no figures about real people.
 */

function Stage({ children }: { children: ReactNode }) {
  return (
    <div
      aria-hidden="true"
      className="relative isolate flex min-h-[460px] items-center justify-center overflow-hidden rounded-[32px] border border-line bg-linear-to-br from-brand-soft/80 via-soft to-soft p-8 phone:min-h-[400px] phone:rounded-[24px] phone:p-5"
    >
      <div className="absolute -top-24 -right-20 -z-10 size-80 rounded-full bg-primary-light/25 blur-3xl" />
      <div className="absolute -bottom-28 -left-16 -z-10 size-72 rounded-full bg-primary/10 blur-3xl" />
      <div className="relative w-full max-w-[460px]">{children}</div>
    </div>
  )
}

const card = 'rounded-[20px] border border-line bg-surface p-5 shadow-float'

/** A line of text, drawn as a bar. */
function Bar({ w = 'w-full' }: { w?: string }) {
  return <span className={`block h-2.5 rounded-full bg-line ${w}`} />
}

/** The two things anyone can do without an account: ask for help, and check on it later. */
export function IntakeStage() {
  return (
    <Stage>
      <div className={`${card} w-[86%]`}>
        <p className="font-heading text-[15px] font-medium">Tell us what happened</p>
        <div className="mt-3 space-y-2.5 rounded-xl border border-line bg-soft p-3.5">
          <Bar />
          <Bar w="w-[88%]" />
          <Bar w="w-[54%]" />
        </div>
        <div className="mt-4 flex items-center justify-between gap-3">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-line px-3 py-1.5 text-xs text-ink/75">
            <Paperclip size={13} /> Attach documents
          </span>
          <span className="rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-white shadow-button">Submit</span>
        </div>
      </div>

      <div className={`${card} -mt-5 ml-auto w-[78%]`}>
        <p className="flex items-center gap-2 font-heading text-[15px] font-medium">
          <Search size={15} className="text-brand" /> Check on your case
        </p>
        <div className="mt-3 grid grid-cols-2 gap-2.5">
          <div className="rounded-xl border border-line p-2.5">
            <p className="text-[11px] text-mute">Reference</p>
            <span className="mt-1.5 block h-2.5 w-16 rounded-full bg-line" />
          </div>
          <div className="rounded-xl border border-line p-2.5">
            <p className="text-[11px] text-mute">Access code</p>
            <p className="mt-0.5 text-sm/none tracking-[0.2em] text-ink/60">••••••</p>
          </div>
        </div>
        <p className="mt-3 flex items-center gap-1.5 text-xs text-ink/70">
          <Check size={14} className="text-ok" /> No account needed
        </p>
      </div>
    </Stage>
  )
}

const TIMELINE = [
  { what: 'Note added', detail: 'The client has the notice letter.', when: 'Today' },
  { what: 'Document added', detail: 'Notice letter, 2 pages.', when: 'Yesterday' },
  { what: 'Case assigned', detail: 'To a paralegal in the Land focus area.', when: '3 days ago' },
]

/** One case file: the six sections every case has, a timeline, and a task with its date. */
export function CaseWorkStage() {
  return (
    <Stage>
      <div className={`${card} w-full`}>
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="font-heading text-base font-semibold">Eviction without notice</p>
            <p className="text-[11px] text-mute">Sample case</p>
          </div>
          <span className="rounded-full bg-warn-soft px-2.5 py-1 text-[11px] font-semibold text-warn">Open</span>
        </div>

        <div className="mt-4 flex flex-wrap gap-1.5">
          {CASE_SECTIONS.map((s) => (
            <span
              key={s.slug}
              className={`rounded-full px-3 py-1 text-xs ${s.label === 'Timeline' ? 'bg-primary font-medium text-white' : 'border border-line text-ink/75'}`}
            >
              {s.label}
            </span>
          ))}
        </div>

        <ol className="mt-5 space-y-4 border-l border-line pl-5">
          {TIMELINE.map((t) => (
            <li key={t.what} className="relative">
              <span className="absolute top-1.5 -left-[26px] size-2.5 rounded-full border-2 border-surface bg-brand ring-1 ring-line" />
              <p className="flex items-baseline justify-between gap-3 text-[13px]">
                <b className="font-semibold">{t.what}</b>
                <span className="shrink-0 text-[11px] text-mute">{t.when}</span>
              </p>
              <p className="text-xs text-ink/70">{t.detail}</p>
            </li>
          ))}
        </ol>
      </div>

      <div className={`${card} -mt-4 ml-auto flex w-[82%] items-center gap-3 py-4`}>
        <span className="grid size-8 shrink-0 place-items-center rounded-full border-2 border-brand text-brand">
          <FilePlus2 size={14} />
        </span>
        <div className="min-w-0">
          <p className="truncate text-[13px] font-semibold">Prepare the court filing</p>
          <p className="text-[11px] text-bad">Due tomorrow</p>
        </div>
      </div>
    </Stage>
  )
}

const SAMPLE_PERMISSIONS: readonly { key: Permission; on: boolean }[] = [
  { key: 'view_focus_cases', on: true },
  { key: 'create_cases', on: true },
  { key: 'edit_cases', on: true },
  { key: 'assign_cases', on: false },
  { key: 'manage_case_submissions', on: false },
  { key: 'onboard_paralegals', on: false },
]

/** What a person may do is a list of permissions the server enforces, not a job title. */
export function PermissionsStage() {
  return (
    <Stage>
      <div className={`${card} w-full`}>
        <p className="font-heading text-[15px] font-medium">What this person may do</p>
        <ul className="mt-3 divide-y divide-line">
          {SAMPLE_PERMISSIONS.map((p) => (
            <li key={p.key} className="flex items-center justify-between gap-4 py-3 text-[13px]">
              <span className={p.on ? '' : 'text-ink/55'}>{permissionLabel(p.key)}</span>
              <span className={`relative h-5 w-9 shrink-0 rounded-full ${p.on ? 'bg-primary' : 'bg-line'}`}>
                <span className={`absolute top-0.5 size-4 rounded-full bg-white shadow-sm ${p.on ? 'left-[18px]' : 'left-0.5'}`} />
              </span>
            </li>
          ))}
        </ul>
      </div>

      <div className={`${card} -mt-4 ml-auto flex w-[84%] items-center gap-3 py-4`}>
        <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-brand-soft text-brand">
          <KeyRound size={17} />
        </span>
        <p className="text-xs text-ink/75">
          <b className="block text-[13px] font-semibold text-ink">A job title grants nothing</b>
          Only the permissions above do, and the server checks them.
        </p>
      </div>
    </Stage>
  )
}
