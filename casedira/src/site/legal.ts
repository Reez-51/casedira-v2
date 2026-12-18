/*
 * The legal pages' text: the privacy policy and the terms and conditions.
 *
 * THESE ARE DRAFTS, written from what the product does today (the forms, the documented API behaviour and the
 * code), NOT legal advice and NOT reviewed by a lawyer. Rules that depend on the organisation and the country it
 * works in (the legal entity, how long records are kept, which law governs, data-protection rights and the
 * regulator) are written in general terms on purpose and must be completed by the organisation's counsel.
 *
 * While LEGAL_REVIEWED is false, both pages show a notice saying so. Set it to true only after a lawyer has
 * approved the final text, and update LEGAL_LAST_UPDATED when the text changes.
 */

export const LEGAL_REVIEWED = false

/** `YYYY-MM-DD`: the day the wording was last changed. */
export const LEGAL_LAST_UPDATED = '2026-12-18'

export interface LegalSection {
  id: string
  title: string
  paragraphs?: readonly string[]
  bullets?: readonly string[]
  /** Paragraphs after the bullets. */
  closing?: readonly string[]
}

export interface LegalDoc {
  title: string
  intro: string
  sections: readonly LegalSection[]
}

export const PRIVACY: LegalDoc = {
  title: 'Privacy policy',
  intro:
    'This policy explains what personal information the CaseDira website and its forms collect, how it is used, who can see it, and what choices you have.',
  sections: [
    {
      id: 'who',
      title: 'Who this policy covers',
      paragraphs: [
        '“We” means the organisation that runs this CaseDira service. The policy covers three groups of people: those who ask for help through the case form, those who apply to become paralegals, and the staff who sign in to the workspace. It also covers anyone who writes to us or simply visits the public pages.',
        'The case form and the application form each show a short privacy notice at the point where you send them. That notice is about what you are sending there; this policy is about the site as a whole.',
      ],
    },
    {
      id: 'collect',
      title: 'What we collect',
      bullets: [
        'If you submit a case: the details you enter (such as your name, how to reach you, and a description of your situation), any files you attach, the access code you choose, and the version of the privacy notice you agreed to.',
        'If you apply to become a paralegal: the details you enter (such as your background and experience), your referees’ contact details, any files you attach, and your declarations.',
        'If you are staff: your name, work email, title, role and permissions, the focus areas you work in, and a history of changes made to your account.',
        'If you write to us through the contact form: the message you choose to send. The form opens your own email app, so we receive only what you send from it.',
        'Technical information: like most websites, the servers that deliver this site and its service may record your IP address, browser type and the time of each request, to keep the service secure and running.',
      ],
    },
    {
      id: 'use',
      title: 'How we use it',
      bullets: [
        'To read and act on requests for help, and to contact you about them.',
        'To review applications to become a paralegal, and to invite the people who are accepted.',
        'To run the staff workspace: cases, tasks, deadlines, permissions and the history of changes.',
        'To keep the service secure, prevent misuse and fix problems.',
        'To meet our legal obligations.',
      ],
    },
    {
      id: 'codes',
      title: 'Access codes',
      paragraphs: [
        'When you submit a case or an application you choose an access code. It lets you check on your submission with the reference you are given. Only a scrambled form of the code is kept, so it cannot be shown to you again and we cannot read it. Keep it safe: if you lose it, it cannot be recovered.',
      ],
    },
    {
      id: 'sharing',
      title: 'Who can see your information',
      paragraphs: [
        'Information is visible only to staff whose permissions allow it. What each person can see and do depends on the permissions they were given, and the server checks those permissions on every request. A person’s job title does not by itself give access to anything.',
        'We share information with service providers that help us run the service (see below), and where the law requires it. We do not publish what you send us.',
      ],
    },
    {
      id: 'providers',
      title: 'Service providers',
      bullets: [
        'Hosting providers deliver this website and run the server that stores the information.',
        'Cloudflare Turnstile checks that a visitor is a person on the public forms. It receives technical information from your browser to do so.',
        'Google Fonts supplies the typefaces. When a page loads, your browser contacts Google to fetch them, which shares your IP address with Google.',
      ],
    },
    {
      id: 'cookies',
      title: 'Cookies and browser storage',
      paragraphs: [
        'Staff sign-in uses a secure cookie that keeps a session going. The public pages do not use advertising or tracking cookies.',
        'The staff workspace may keep recent case information and updates that have not yet been sent in the browser’s storage on the staff member’s device, so that work can continue on a weak connection. Staff should use their own devices and sign out on shared ones.',
      ],
    },
    {
      id: 'retention',
      title: 'How long we keep it',
      paragraphs: [
        'We keep information for as long as it is needed to handle a matter, to keep the records the law requires, and to protect the organisation and the people it helps. The organisation will confirm specific periods for each kind of record.',
      ],
    },
    {
      id: 'rights',
      title: 'Your choices and rights',
      paragraphs: [
        'You can ask what information we hold about you, ask us to correct it, or ask us to delete it. You can withdraw an application you made. Some information has to be kept while a matter is open or because the law requires it, and we will tell you if that applies.',
        'To ask, use the contact page. If you think we have handled your information wrongly, you may also complain to the data-protection authority where you live.',
      ],
    },
    {
      id: 'security',
      title: 'How we protect it',
      bullets: [
        'Access follows permissions, and the server enforces them.',
        'Files are stored securely and opened through links that expire after five minutes.',
        'Repeated failed sign-in attempts are limited.',
        'Changes to staff accounts and permissions are recorded in a history that cannot be edited.',
      ],
      closing: ['No system is perfectly secure, and we cannot promise it is. If something goes wrong that affects your information, we will tell you as the law requires.'],
    },
    {
      id: 'changes',
      title: 'Changes to this policy',
      paragraphs: ['If we change this policy we will update the date at the top of this page. If a change matters to you, we will say so more clearly.'],
    },
    {
      id: 'contact',
      title: 'Contact us',
      paragraphs: ['Questions about this policy or your information: please use the contact page.'],
    },
  ],
}

export const TERMS: LegalDoc = {
  title: 'Terms and conditions',
  intro:
    'These terms explain the rules for using the CaseDira website, its public forms and the staff workspace. Please read them before you use the service.',
  sections: [
    {
      id: 'agreeing',
      title: 'Agreeing to these terms',
      paragraphs: ['By using this website, sending a form or signing in, you agree to these terms. If you do not agree, please do not use the service.'],
    },
    {
      id: 'service',
      title: 'What the service is',
      paragraphs: [
        'CaseDira is software that an organisation of community paralegals uses to receive requests for help, manage cases, and run its team. The website has public pages and forms that anyone can use, and a staff workspace that is open by invitation only.',
      ],
    },
    {
      id: 'advice',
      title: 'Not legal advice',
      paragraphs: [
        'The information on this website is general information, not legal advice. Sending a case, an application or a message does not create a lawyer–client relationship, and does not mean we will take your matter. We will tell you what happens next after we have read what you sent.',
      ],
    },
    {
      id: 'emergencies',
      title: 'Emergencies',
      paragraphs: [
        'If you are in danger, or your matter is an emergency, contact your local emergency services first. We do not monitor submissions in real time, and cannot respond to an emergency through this website.',
      ],
    },
    {
      id: 'forms',
      title: 'Using the public forms',
      bullets: [
        'Give information that is true and as complete as you can.',
        'Only attach documents you are entitled to share.',
        'Do not send anything unlawful, abusive or misleading.',
        'Keep your reference and access code safe. The access code cannot be recovered or shown again.',
      ],
    },
    {
      id: 'staff',
      title: 'Staff accounts',
      bullets: [
        'Accounts are created by invitation. Choose your own password and keep it private; do not share your account.',
        'Use the workspace only for the work your permissions are meant for, and treat everything in it as confidential.',
        'Changes to accounts and permissions are recorded in a history that cannot be edited.',
        'An account may be suspended when it is no longer needed or is misused.',
      ],
    },
    {
      id: 'use',
      title: 'Acceptable use',
      paragraphs: ['You must not try to break, probe or overload the service, gain access you were not given, collect information from it in bulk, or use it to harm anyone.'],
    },
    {
      id: 'content',
      title: 'What you send us',
      paragraphs: ['What you send stays yours. By sending it you allow us to use it to handle your request or application, as the privacy policy describes.'],
    },
    {
      id: 'availability',
      title: 'Availability',
      paragraphs: ['We try to keep the service running, but it may be unavailable from time to time, for maintenance or for reasons outside our control. We do not promise it will always work.'],
    },
    {
      id: 'liability',
      title: 'Responsibility',
      paragraphs: ['To the extent the law allows, the service is provided as it is, and we are not responsible for losses that come from using it or not being able to use it. Nothing in these terms limits any right you have that the law does not allow to be limited.'],
    },
    {
      id: 'changes',
      title: 'Changes to these terms',
      paragraphs: ['We may change these terms. The date at the top of this page shows when they last changed. If you keep using the service after a change, you accept the new terms.'],
    },
    {
      id: 'law',
      title: 'Governing law',
      paragraphs: ['These terms are governed by the laws that apply where the organisation running this service is established.'],
    },
    {
      id: 'contact',
      title: 'Contact us',
      paragraphs: ['Questions about these terms: please use the contact page.'],
    },
  ],
}
