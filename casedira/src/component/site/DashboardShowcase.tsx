import { Bell, Search, ShieldCheck } from 'lucide-react'
import { useState } from 'react'
import { formatDate, todayIso } from '../../format'
import { STAFF_ROUTES } from '../../routes'
import { buildShowcase } from '../../site/showcase'
import BrandLogo from '../BrandLogo'
import ProgressBar from '../ProgressBar'

/** The sidebar entries the picture shows, by their real labels. The glyphs and the order are the app's own (`STAFF_ROUTES`). */
const SHOWN = ['Dashboard', 'Cases', 'Tasks', 'Submissions', 'Applications']
const NAV = STAFF_ROUTES.filter((r) => r.nav && SHOWN.includes(r.label)).map((r) => ({
  label: r.label,
  icon: r.nav?.icon ?? '',
  badge: r.nav?.overdueBadge === true,
}))

function Stat({ label, value, tone = 'plain', className = '' }: { label: string; value: number; tone?: 'plain' | 'bad'; className?: string }) {
  return (
    <div className={`rounded-2xl border border-line p-3.5 ${className}`}>
      <p className="text-xs text-mute">{label}</p>
      <p className={`mt-2 font-heading text-[26px]/none font-bold tabular-nums ${tone === 'bad' ? 'text-bad' : ''}`}>{value}</p>
    </div>
  )
}

/**
 * The landing page's picture of the dashboard, with a floating "at a glance" card over its corner.
 *
 * It is drawn, not a screenshot or a live embed, so it stays sharp at every size and follows light and dark.
 * It uses the app's own tokens, the real sidebar labels and glyphs, and the same words the signed-in
 * dashboard uses. Every number and every "why this case is flagged" sentence is worked out by the dashboard's
 * own rules (`buildShowcase`) over a SAMPLE caseload, and the caption says so. The picture shows only what is
 * counted by rules: the dashboard's AI card is not connected to any AI service, so none is shown.
 *
 * Decorative (`aria-hidden`): the words around it carry the meaning.
 */
export default function DashboardShowcase() {
  const [show] = useState(() => buildShowcase(todayIso()))
  const { counts, alerts } = show
  const shown = alerts.slice(0, 3)

  return (
    <figure className="relative mx-auto max-w-[1100px] animate-rise text-left [animation-delay:240ms]">
      <div aria-hidden="true" className="relative">
        {/* The window: a hairline bezel around the app, with a long soft shadow. */}
        <div className="rounded-[30px] border border-line bg-surface/60 p-2 shadow-window backdrop-blur phone:rounded-[22px] phone:p-1.5">
          <div className="relative overflow-hidden rounded-[23px] border border-line bg-surface phone:rounded-[17px]">
            <div className="grid h-[580px] grid-cols-[224px_1fr] tablet:grid-cols-[72px_1fr] phone:h-[400px] phone:grid-cols-1">
              {/* Sidebar: the real labels and glyphs; icon-only when the window is narrow, hidden on a phone. */}
              <div className="p-3 phone:hidden">
                <div className="h-full rounded-2xl bg-soft p-3">
                  <div className="py-3 text-center text-brand tablet:hidden">
                    <BrandLogo />
                  </div>
                  <ul className="mt-2 space-y-1 tablet:mt-1">
                    {NAV.map((item, i) => (
                      <li
                        key={item.label}
                        className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-[13.5px] tablet:justify-center tablet:px-0 ${
                          i === 0 ? 'bg-brand-soft font-medium text-brand' : 'text-ink'
                        }`}
                      >
                        <span className="w-5 text-center text-brand">{item.icon}</span>
                        <span className="tablet:hidden">{item.label}</span>
                        {item.badge && show.overdueTasks > 0 && (
                          <span className="ml-auto grid min-w-5 place-items-center rounded-full bg-primary px-1.5 text-[11px] font-semibold text-white tablet:hidden">
                            {show.overdueTasks}
                          </span>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              </div>

              <div className="min-w-0 space-y-4 p-5 pl-2 phone:p-4 tablet:pl-2 phone:pl-4">
                {/* Top bar: greeting, search, bell, who is signed in. */}
                <div className="flex items-center gap-3 rounded-2xl border border-line px-4 py-2.5">
                  <div className="min-w-0 text-[13px]/tight">
                    <p className="truncate text-mute">
                      Good morning, <b className="font-semibold text-ink">Ada Obi</b>
                    </p>
                    <p className="text-xs text-mute">Director</p>
                  </div>
                  <div className="ml-4 flex min-w-0 flex-1 items-center gap-2 rounded-full bg-soft px-4 py-2 text-[12.5px] text-mute phone:hidden">
                    <Search size={14} />
                    <span className="truncate">Search cases, people, documents</span>
                  </div>
                  <span className="relative ml-auto grid size-9 shrink-0 place-items-center rounded-full bg-brand-soft text-brand">
                    <Bell size={16} />
                    <span className="absolute -top-1 -right-1 grid size-4 place-items-center rounded-full bg-bad text-[10px] font-bold text-white">
                      {show.overdueTasks}
                    </span>
                  </span>
                  <span className="grid size-9 shrink-0 place-items-center rounded-full bg-linear-to-br from-primary-2 to-primary-deep text-xs font-bold text-white">
                    AO
                  </span>
                </div>

                <div className="flex items-end justify-between gap-4">
                  <div>
                    <p className="font-heading text-2xl/tight font-bold">Dashboard</p>
                    <p className="text-[12.5px] text-mute">Overview of cases available to your account.</p>
                  </div>
                  <span className="shrink-0 rounded-xl bg-primary px-3.5 py-2 text-xs font-semibold whitespace-nowrap text-white">New case</span>
                </div>

                <div className="grid grid-cols-5 gap-3 phone:grid-cols-3">
                  <Stat label="All cases" value={counts.all} />
                  <Stat label="Open" value={counts.open} />
                  <Stat label="On hold" value={counts.onHold} className="phone:hidden" />
                  <Stat label="Closed" value={counts.closed} className="phone:hidden" />
                  <Stat label="Urgent" value={counts.urgent} tone="bad" />
                </div>

                <div className="rounded-2xl bg-hero px-5 py-4 text-white">
                  <p className="font-heading text-lg/snug font-semibold">
                    {counts.urgent} urgent {counts.urgent === 1 ? 'case requires' : 'cases require'} attention
                  </p>
                  <p className="mt-1 max-w-[520px] text-[12.5px] text-white/85 phone:hidden">
                    Review your assigned and otherwise accessible cases below. Urgent and safety-related cases appear first.
                  </p>
                </div>

                <div className="rounded-2xl border border-line p-4">
                  <p className="flex items-center gap-2 text-[14px]">
                    <span className="font-heading font-medium">Needs attention</span>
                    <span className="text-xs text-mute">{alerts.length} flagged</span>
                  </p>
                  <ul className="mt-3 grid grid-cols-3 gap-3 tablet:grid-cols-2 phone:grid-cols-1">
                    {shown.map((a, i) => (
                      <li key={a.id} className={`rounded-[14px] border border-line p-3 ${i === 2 ? 'tablet:hidden' : ''} ${i > 0 ? 'phone:hidden' : ''}`}>
                        <p className="truncate text-[13.5px] font-semibold">{a.title}</p>
                        <p className="truncate text-[11px] text-mute">{a.reference}</p>
                        <ul className="mt-2 space-y-1">
                          {a.reasons.slice(0, 2).map((r) => (
                            <li key={r.kind} className="flex items-start gap-2 text-[12px]/snug">
                              <span className={`mt-[5px] size-1.5 shrink-0 rounded-full ${r.severity === 'high' ? 'bg-bad' : 'bg-warn'}`} />
                              <span>{r.text}</span>
                            </li>
                          ))}
                        </ul>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
            {/* The picture is cropped, not complete: it fades out where the real page carries on. */}
            <div className="pointer-events-none absolute inset-x-0 bottom-0 h-36 bg-linear-to-t from-surface to-transparent phone:h-20" />
          </div>
        </div>

        {/* Floating over the window's lower-left corner: the dashboard's "At a glance", worked out from the same sample.
            Under 1100px the two cards stop floating over its content and sit as a row across its bottom edge. */}
        <div className="contents tablet:relative tablet:z-10 tablet:-mt-16 tablet:flex tablet:items-start tablet:justify-center tablet:gap-4 tablet:px-5 phone:block phone:px-3">
        <div className="absolute -bottom-16 -left-16 z-10 w-[286px] animate-rise rounded-[22px] border border-line bg-surface p-5 shadow-float [animation-delay:520ms] tablet:static tablet:w-[340px] tablet:shrink-0 phone:w-auto">
          <p className="font-heading text-[15px] font-medium">At a glance</p>
          <p className="mt-3 flex items-baseline justify-between gap-2 text-sm">
            <span>Cases closed</span>
            <span className="font-semibold tabular-nums">
              {counts.closed} of {counts.all}
            </span>
          </p>
          <ProgressBar value={show.closedPercent} className="mt-2" />
          <p className="text-xs text-mute">{show.closedPercent}% of this sample caseload is closed.</p>
          <div className="mt-4 grid grid-cols-2 gap-2.5">
            <div className="rounded-[14px] border border-line p-3">
              <p className="text-[11px] text-mute">Overdue tasks</p>
              <p className="mt-1 text-xl/none font-semibold text-bad tabular-nums">{show.overdueTasks}</p>
            </div>
            <div className="rounded-[14px] border border-line p-3">
              <p className="text-[11px] text-mute">Due in 7 days</p>
              <p className="mt-1 text-xl/none font-semibold tabular-nums">{show.dueSoonTasks}</p>
            </div>
          </div>
          {show.next && (
            <div className="mt-4 text-xs">
              <p className="text-mute">Next case deadline</p>
              <p className="mt-0.5 text-sm">
                <b className="font-semibold">{formatDate(show.next.date)}</b> <span className="text-mute">({show.nextText})</span>
              </p>
              <p className="truncate text-mute">
                {show.next.reference} · {show.next.title}
              </p>
            </div>
          )}
        </div>

        {/* Floating over the lower-right corner, where the picture fades out: what it does and does not claim. */}
        <div className="absolute -right-10 -bottom-14 z-10 flex w-[268px] animate-rise gap-3 rounded-[20px] border border-line bg-surface p-4 shadow-float [animation-delay:700ms] tablet:static tablet:w-[268px] tablet:shrink-0 phone:hidden">
          <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-brand-soft text-brand">
            <ShieldCheck size={18} />
          </span>
          <div>
            <p className="text-[13px] font-semibold">Counted by fixed rules</p>
            <p className="mt-0.5 text-xs text-mute">Priorities come from your own cases and dates, never from AI.</p>
          </div>
        </div>
        </div>
      </div>

      <figcaption className="mt-24 text-center text-[13px] text-ink/60 tablet:mt-8">
        Illustration of the dashboard. The cases and numbers are samples.
      </figcaption>
    </figure>
  )
}
