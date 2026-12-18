import {
  CalendarClock,
  ClipboardList,
  FileText,
  FolderOpen,
  GraduationCap,
  History,
  Inbox,
  KeyRound,
  Layers,
  ScrollText,
  Search,
  TriangleAlert,
  UserPlus,
  Users,
  type LucideIcon,
} from 'lucide-react'
import { PATHS } from '../routes.ts'

/*
 * The words of the public website.
 *
 * COPY FOR THE OWNER TO REVIEW. Every claim below describes something the app does today (the screens that
 * are built and the API's documented behaviour). There are no statistics, customers, quotes, awards or
 * certifications, because there are none to cite; do not add any that are not true. Mission and vision are
 * written for the product and should be replaced by the organisation's own words if it has them.
 */

export interface Feature {
  icon: LucideIcon
  title: string
  text: string
  /** Where the real screen is, when a visitor may open it. */
  link?: { to: string; label: string }
}

export interface FeatureGroup {
  id: string
  title: string
  intro: string
  features: readonly Feature[]
}

export const FEATURE_GROUPS: readonly FeatureGroup[] = [
  {
    id: 'intake',
    title: 'Intake and triage',
    intro: 'Requests for help arrive in an organised way and are looked at by the right people.',
    features: [
      {
        icon: Inbox,
        title: 'An open case form',
        text: 'Anyone can describe their situation and attach documents without an account. They get a reference and an access code to come back with.',
        link: { to: PATHS.submit, label: 'Open the case form' },
      },
      {
        icon: ClipboardList,
        title: 'A submission inbox',
        text: 'Staff move each submission through stages, run a conflict check, keep notes, and turn it into a case when it is accepted.',
      },
      {
        icon: Search,
        title: 'Status checks for the public',
        text: 'People check on a submission or an application themselves, with the reference and access code. The code is stored scrambled, so it cannot be read back.',
        link: { to: PATHS.submitStatus, label: 'Check on a submission' },
      },
    ],
  },
  {
    id: 'case-work',
    title: 'Case work',
    intro: 'Everything about a matter lives in one record that the whole team can follow.',
    features: [
      {
        icon: FolderOpen,
        title: 'Case files',
        text: 'The client, the matter, its stage and outcome, who is assigned, the focus area and the deadline, in one place that can be edited as the matter moves.',
      },
      {
        icon: History,
        title: 'Timeline and notes',
        text: 'Notes and everything that happened, newest first, so anyone picking a case up can see where it stands.',
      },
      {
        icon: Users,
        title: 'Parties',
        text: 'The other people in the matter, such as the opposing party, witnesses and counsel, kept with the case.',
      },
      {
        icon: FileText,
        title: 'Documents',
        text: 'Files go straight to secure storage. To open one, the app asks for a link that expires after five minutes.',
      },
      {
        icon: CalendarClock,
        title: 'Tasks and deadlines',
        text: 'Hearings, filing deadlines, limitation dates and meetings, with an overdue count in the sidebar and on the bell.',
      },
      {
        icon: TriangleAlert,
        title: 'Urgent and safety flags',
        text: 'Safety concerns and urgent matters are flagged and listed first, so the cases that cannot wait are never buried.',
      },
    ],
  },
  {
    id: 'team',
    title: 'Team and access',
    intro: 'Bring people in, and give each one exactly the access their work needs.',
    features: [
      {
        icon: KeyRound,
        title: 'Roles and permissions',
        text: 'Sixteen permissions decide what each person can see and do. A job title grants nothing by itself, and the server enforces the rules, not just the screen.',
      },
      {
        icon: UserPlus,
        title: 'Invitations',
        text: 'Invite a paralegal or a supervisor by email. They follow the link and choose their own password.',
      },
      {
        icon: GraduationCap,
        title: 'Paralegal applications',
        text: 'People who want to become paralegals apply through an open form. The team reviews applications and invites the people it accepts.',
        link: { to: PATHS.apply, label: 'Open the application form' },
      },
      {
        icon: Layers,
        title: 'Focus areas',
        text: 'Organise cases and people by area of law, and filter the caseload by it.',
      },
      {
        icon: ScrollText,
        title: 'Staff history',
        text: 'A record of who changed whom: new accounts, roles, permissions and status. It is written by the database itself, so it cannot be edited or deleted.',
      },
    ],
  },
]

/** The six shown on the home page. */
export const HOME_FEATURES: readonly Feature[] = [
  FEATURE_GROUPS[0].features[0],
  FEATURE_GROUPS[1].features[0],
  FEATURE_GROUPS[1].features[3],
  FEATURE_GROUPS[1].features[4],
  FEATURE_GROUPS[1].features[5],
  FEATURE_GROUPS[2].features[0],
]

export interface Step {
  title: string
  text: string
  points: readonly string[]
  link?: { to: string; label: string }
}

/** From a request for help to a closed case. */
export const CASE_STEPS: readonly Step[] = [
  {
    title: 'Someone asks for help',
    text: 'A person fills in the open case form. No account is needed.',
    points: ['They describe the matter and can attach documents.', 'They receive a reference and an access code.', 'They can check progress later with both.'],
    link: { to: PATHS.submit, label: 'See the case form' },
  },
  {
    title: 'The team triages it',
    text: 'Staff with the right permissions review what came in.',
    points: ['Move it through stages and add notes.', 'Run a conflict check.', 'Accept it and turn it into a case.'],
  },
  {
    title: 'A paralegal takes the case',
    text: 'The case is assigned, and its file starts to fill.',
    points: ['A lead and a team are assigned.', 'Notes, parties and documents are added as the matter moves.', 'Everyone allowed to see the case sees the same record.'],
  },
  {
    title: 'Deadlines stay in view',
    text: 'Dates and priorities surface without anyone having to hunt for them.',
    points: ['Tasks carry due dates, with overdue ones counted.', 'Urgent and safety cases are listed first.', 'The dashboard shows what needs attention.'],
  },
  {
    title: 'The case is closed with a record',
    text: 'When the matter ends, the outcome and closing notes are recorded.',
    points: ['Choose the outcome and write the closing notes.', 'The history stays with the case.', 'Reopen it if the matter returns.'],
  },
]

/** How a new colleague joins. */
export const JOIN_STEPS: readonly Step[] = [
  {
    title: 'Apply',
    text: 'The applicant fills in the open form and gets a reference and access code to check on, or withdraw, the application.',
    points: [],
    link: { to: PATHS.apply, label: 'See the application form' },
  },
  { title: 'Review', text: 'People with the right permission read the application and decide what happens next.', points: [] },
  { title: 'Invitation', text: 'An accepted applicant is invited by email, with a link that is theirs alone.', points: [] },
  { title: 'Choose a password', text: 'They follow the link, choose a password, and sign in. Their access is whatever they were given, no more.', points: [] },
]

export interface Benefit {
  title: string
  text: string
}

export const BENEFITS: readonly Benefit[] = [
  { title: 'Nothing slips', text: 'Overdue tasks, passed deadlines, urgent matters and safety concerns surface on their own instead of waiting to be noticed.' },
  { title: 'The right people see the right cases', text: 'Access follows permissions, checked by the server on every request.' },
  { title: 'One record for each matter', text: 'Notes, parties, documents, tasks and history stay together, so a case can change hands without losing its thread.' },
  { title: 'Clear for the people you help', text: 'People can check on their own submission with a reference and access code, without needing an account.' },
  { title: 'Straightforward to onboard', text: 'Invite a colleague by email and give them the access they need: they choose their own password.' },
]

export interface Principle {
  title: string
  text: string
}

/** What the product is built around. Each one shows up in how the app behaves. */
export const PRINCIPLES: readonly Principle[] = [
  { title: 'Safety comes first', text: 'A safety concern is flagged on the case and listed ahead of everything else, wherever the case is shown.' },
  { title: 'Access follows responsibility', text: 'What a person can see and do comes from the permissions they were given, never from a title.' },
  { title: 'Simple under pressure', text: 'Screens are plain and quick to read, and work on a phone as well as a desk.' },
  { title: 'Respect for the people we serve', text: 'People ask for help in their own words, check on it themselves, and are told what happens to what they send.' },
]

export interface Story {
  id: 'intake' | 'case' | 'team'
  eyebrow: string
  title: string
  text: string
  points: readonly string[]
  link: { to: string; label: string }
}

/** The three stories on the home page, each beside a picture of the screen it describes. */
export const STORIES: readonly Story[] = [
  {
    id: 'intake',
    eyebrow: 'Intake',
    title: 'Anyone can ask for help, with no account',
    text: 'People describe their situation in an open form and attach documents. They get a reference and an access code to come back and check on it, and the team triages every submission.',
    points: [
      'An open form: no sign-up, no password',
      'A reference and access code to check progress later',
      'Staff with the right permission triage each submission',
    ],
    link: { to: PATHS.features, label: 'See the intake tools' },
  },
  {
    id: 'case',
    eyebrow: 'Case work',
    title: 'One file for every matter',
    text: 'A case keeps its client, stage, deadline and assignments together with the notes, parties, documents and tasks around it. The timeline records what happened, newest first.',
    points: [
      'Six sections in every case file',
      'Documents go straight to secure storage and open through a link that expires after five minutes',
      'Tasks carry due dates, so late work is counted on the sidebar and the bell',
    ],
    link: { to: PATHS.howItWorks, label: 'See how a case moves' },
  },
  {
    id: 'team',
    eyebrow: 'Your team',
    title: 'Each person sees only what they should',
    text: 'Permissions decide what each person can see and do. A job title grants nothing by itself, and the server enforces the rules, not just the screens.',
    points: [
      'Invite a colleague by email: they choose their own password',
      'Suspend or reactivate people as roles change',
      'A staff history records who did what',
    ],
    link: { to: PATHS.about, label: 'About CaseDira' },
  },
]
