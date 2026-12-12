/* ===== API LAYER =====
   Set CONFIG.USE_MOCK=false and CONFIG.API_BASE to your backend. Expected JSON endpoints:
   GET  /dashboard   -> {active,completed,pending,health,weekDelta,summary}
   GET  /cases       -> [{id,client,community,cat,issue,stage,status,tone,date,progress,timeline:[{t,d}]}]
   GET  /actions     -> [{id,label,caseId,progress,late}]
   POST /cases/:id/followup-draft {lang} -> {text}
   POST /cases/:id/followups {text}      -> {ok:true}
   POST /assistant/ask {question}        -> {answer}
   POST /sync {ops:[{id,type,caseId,payload,createdAt}]} -> {results:[{id,status:'ok'|'rejected'|'conflict',reason?}]}
   Auth: set CONFIG.TOKEN. The server must ignore an op id it has already applied (idempotency). */

export type Tone = '' | 'b' | 'w' | 'ok'

export interface TimelineEntry {
  t: string
  d: string
}

export interface Case {
  id: string
  client: string
  community: string
  cat: string
  issue: string
  stage: string
  status: string
  tone: Tone
  progress: number
  date?: string
  timeline: TimelineEntry[]
}

export interface DashboardData {
  active?: number
  completed?: number
  pending?: number
  health?: number
  weekDelta?: string
  summary: string
}

export interface Action {
  id: string
  label: string
  caseId: string
  progress: number
  late?: boolean
}

/** A write made on the device that still has to reach the server. */
export interface QueueOp {
  id: string
  type: 'followup'
  caseId: string
  payload: { text: string }
  createdAt: string
  attempts: number
  state: 'pending' | 'failed'
  reason?: string
}

export interface SyncResult {
  id: string
  status: 'ok' | 'rejected' | 'conflict'
  reason?: string
}

export const CONFIG: { API_BASE: string; USE_MOCK: boolean; TOKEN: string | null } = {
  API_BASE: '/api/v1',
  USE_MOCK: true,
  TOKEN: null,
}

async function request<T>(
  path: string,
  options: { method?: string; body?: unknown } = {},
): Promise<T> {
  const res = await fetch(CONFIG.API_BASE + path, {
    method: options.method ?? 'GET',
    headers: {
      'Content-Type': 'application/json',
      ...(CONFIG.TOKEN ? { Authorization: 'Bearer ' + CONFIG.TOKEN } : {}),
    },
    body: options.body ? JSON.stringify(options.body) : undefined,
  })
  if (!res.ok) throw new Error('Request failed (' + res.status + ')')
  return res.json() as Promise<T>
}

const post = <T>(path: string, body: unknown) => request<T>(path, { method: 'POST', body })

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))

/** The real request, or (while CONFIG.USE_MOCK) the mock value after an optional fake delay. */
function respond<T>(live: () => Promise<T>, mock: () => T, delay = 0): Promise<T> {
  if (!CONFIG.USE_MOCK) return live()
  return delay ? wait(delay).then(mock) : Promise.resolve(mock())
}

const MOCK: {
  dash: DashboardData
  cases: Case[]
  actions: Action[]
  draft: string
  answer: string
} = {
  dash: {
    active: 7,
    completed: 2,
    pending: 6,
    health: 54,
    weekDelta: '+1 this week',
    summary:
      'CaseDira has identified urgent deadlines,missing documents and stalled follow-ups across your active cases.',
  },
  cases: [
    {
      id: 'NM-101',
      client: 'Mwangi family',
      community: 'Kilifi',
      cat: 'Land',
      issue: 'Land title dispute',
      stage: 'Survey map requested',
      status: 'Needs action',
      tone: 'b',
      progress: 75,
      timeline: [
        { t: 'Registrar asked for certified survey map', d: '2 hours ago' },
        { t: 'Objection filed with land office', d: '28 Nov' },
        { t: 'Case opened at community meeting', d: '12 Oct' },
      ],
    },
    {
      id: 'NM-102',
      client: 'Hawa Said',
      community: 'Riverside',
      cat: 'Water',
      issue: 'Water access rights',
      stage: 'Evidence gathering',
      status: 'In progress',
      tone: '',
      progress: 50,
      timeline: [
        { t: 'Asked about court fee waiver', d: 'Mon' },
        { t: 'Water committee statement recorded', d: '30 Nov' },
      ],
    },
    {
      id: 'NM-103',
      client: 'Peter Odhiambo',
      community: 'Kisumu',
      cat: 'Birth registration',
      issue: 'Birth registration',
      stage: 'Documents submitted',
      status: 'Submitted',
      tone: '',
      progress: 90,
      timeline: [{ t: 'Application lodged at civil registry', d: '3 Dec' }],
    },
    {
      id: 'NM-104',
      client: 'Grace Wanjiru',
      community: 'Nakuru',
      cat: 'Inheritance',
      issue: 'Inheritance claim',
      stage: 'Awaiting client reply',
      status: 'Needs action',
      tone: 'w',
      progress: 30,
      timeline: [
        { t: 'No contact for 30 days', d: 'Today' },
        { t: 'Hearing notice received', d: 'Tue' },
      ],
    },
    {
      id: 'NM-105',
      client: 'Riverside Co-op',
      community: 'Riverside',
      cat: 'Land',
      issue: 'Community land rights',
      stage: 'Hearing scheduled',
      status: 'Ready to file',
      tone: 'ok',
      progress: 100,
      timeline: [{ t: 'All forms complete', d: '1 Dec' }],
    },
  ],
  actions: [
    { id: 'a1', label: 'Send survey map request', caseId: 'NM-101', progress: 75, late: true },
    { id: 'a3', label: 'Call Grace Wanjiru', caseId: 'NM-104', progress: 30, late: true },
    { id: 'a2', label: 'Reply on court fees', caseId: 'NM-102', progress: 70 },
    { id: 'a4', label: 'Confirm hearing notice', caseId: 'NM-105', progress: 50 },
  ],
  draft:
    'Dear client,\n\nThank you for your patience. We have asked the land office for the next steps and will update you by Friday. Please bring any old survey papers to our next meeting.\n\nKind regards,\nAmina Okafor, Community Paralegal',
  answer:
    'Based on your open cases, Mwangi family is the most urgent: the registrar needs a certified survey map by Friday. The family keeps an older map at the chief’s office, so a visit there would resolve it.',
}

export const api = {
  sync: (ops: QueueOp[]) =>
    respond(
      () => post<{ results: SyncResult[] }>('/sync', { ops }),
      () => ({ results: ops.map((o) => ({ id: o.id, status: 'ok' as const })) }),
      1000,
    ),

  dash: () => respond(() => request<DashboardData>('/dashboard'), () => MOCK.dash, 500),

  cases: () => respond(() => request<Case[]>('/cases'), () => MOCK.cases),

  actions: () => respond(() => request<Action[]>('/actions'), () => MOCK.actions),

  draft: (id: string, lang: string) =>
    respond(
      () => post<{ text: string }>(`/cases/${id}/followup-draft`, { lang }),
      () => ({ text: MOCK.draft }),
      900,
    ),

  saveFollowup: (id: string, text: string) =>
    respond(
      () => post<{ ok: boolean }>(`/cases/${id}/followups`, { text }),
      () => ({ ok: true }),
      300,
    ),

  ask: (question: string) =>
    respond(
      () => post<{ answer: string }>('/assistant/ask', { question }),
      () => ({ answer: MOCK.answer }),
      900,
    ),
}
