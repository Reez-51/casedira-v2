import { Info, Mail, MapPin, Phone, Send, TriangleAlert } from 'lucide-react'
import { useRef, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import Button from '../../../component/Button'
import { Field } from '../../../component/form/Field'
import { describedBy, inputClass } from '../../../component/form/fieldStyle'
import { Container, IconTile, PageHero } from '../../../component/site/SiteBlocks'
import { useDocumentTitle } from '../../../hooks/useDocumentTitle'
import { PATHS } from '../../../routes'
import { buildMailto, CONTACT_LIMITS, validateContact, type ContactErrors, type ContactValues } from '../../../site/contact'
import { telHref } from '../../../site/resolveSiteConfig'
import { SITE } from '../../../site/siteConfig'

const EMPTY: ContactValues = { name: '', email: '', subject: '', message: '' }
const ORDER: (keyof ContactValues)[] = ['name', 'email', 'subject', 'message']

type Outcome =
  | { kind: 'handed-over' } // the email app was asked to open; nothing is sent until the person presses Send there
  | { kind: 'not-sent'; reason: string }
  | null

/** The ways to reach the organisation. Each one only appears if it was configured: nothing is invented. */
function ContactDetails() {
  const rows = [
    SITE.contactEmail && {
      icon: Mail,
      label: 'Email',
      value: (
        <a href={`mailto:${SITE.contactEmail}`} className="font-medium text-brand hover:underline">
          {SITE.contactEmail}
        </a>
      ),
    },
    SITE.contactPhone && {
      icon: Phone,
      label: 'Phone',
      value: (
        <a href={telHref(SITE.contactPhone)} className="font-medium text-brand hover:underline">
          {SITE.contactPhone}
        </a>
      ),
    },
    SITE.contactAddress && { icon: MapPin, label: 'Address', value: <span>{SITE.contactAddress}</span> },
  ].filter((row) => !!row)

  return (
    <div className="space-y-5">
      <div className="rounded-[18px] border border-line bg-surface p-6 shadow-[0_4px_16px_rgba(0,0,0,0.04)]">
        <h2 className="text-lg">Contact information</h2>
        {rows.length > 0 ? (
          <ul className="mt-4 space-y-4">
            {rows.map((row) => (
              <li key={row.label} className="flex items-start gap-3.5">
                <IconTile icon={row.icon} />
                <div className="min-w-0">
                  <p className="text-sm text-mute">{row.label}</p>
                  <p className="break-words">{row.value}</p>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-3 text-[15px] text-mute">
            Direct contact details are not published on this site yet. Use the form, or one of the options below.
          </p>
        )}
      </div>

      <div className="rounded-[18px] border border-line bg-surface p-6 shadow-[0_4px_16px_rgba(0,0,0,0.04)]">
        <h2 className="text-lg">Looking for something else?</h2>
        <ul className="mt-3 space-y-2.5 text-[15px]">
          <li>
            <strong className="font-semibold">Need legal help?</strong>{' '}
            <Link to={PATHS.submit} className="text-brand hover:underline">
              Submit a case
            </Link>{' '}
            (or{' '}
            <Link to={PATHS.submitStatus} className="text-brand hover:underline">
              check on one you sent
            </Link>
            ).
          </li>
          <li>
            <strong className="font-semibold">Want to join as a paralegal?</strong>{' '}
            <Link to={PATHS.apply} className="text-brand hover:underline">
              Apply here
            </Link>
            .
          </li>
          <li>
            <strong className="font-semibold">Part of the team?</strong>{' '}
            <Link to={PATHS.login} className="text-brand hover:underline">
              Sign in
            </Link>
            .
          </li>
        </ul>
        <p className="mt-4 text-sm text-mute">
          If you are in danger, contact your local emergency services first. This website is not monitored for emergencies.
        </p>
      </div>
    </div>
  )
}

/** The form. It validates, then hands the message to the person's email app: it never says "sent" for something it did not send. */
function ContactForm() {
  const [values, setValues] = useState<ContactValues>(EMPTY)
  const [errors, setErrors] = useState<ContactErrors>({})
  const [outcome, setOutcome] = useState<Outcome>(null)
  const formRef = useRef<HTMLFormElement>(null)
  const canSend = SITE.contactEmail !== null

  const set = (key: keyof ContactValues, value: string) => {
    setValues((v) => ({ ...v, [key]: value }))
    // Clear that field's complaint as soon as the person edits it, and forget an old outcome.
    if (errors[key]) setErrors((e) => ({ ...e, [key]: undefined }))
    if (outcome) setOutcome(null)
  }

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setOutcome(null)

    const found = validateContact(values)
    if (Object.keys(found).length > 0) {
      setErrors(found)
      const first = ORDER.find((k) => found[k])
      if (first) formRef.current?.querySelector<HTMLElement>(`#contact-${first}`)?.focus()
      return
    }
    setErrors({})

    if (!SITE.contactEmail) {
      setOutcome({
        kind: 'not-sent',
        reason:
          'Nothing was sent. This website cannot send messages yet: no contact email or contact service has been set up. Your message is still here if you want to copy it.',
      })
      return
    }

    const mailto = buildMailto(SITE.contactEmail, values)
    if ('error' in mailto) {
      setErrors({ message: mailto.error })
      formRef.current?.querySelector<HTMLElement>('#contact-message')?.focus()
      return
    }
    // The email app opens with the message ready. Whether it is then sent is up to the person: we cannot know.
    window.location.assign(mailto.url)
    setOutcome({ kind: 'handed-over' })
  }

  return (
    <form
      ref={formRef}
      onSubmit={onSubmit}
      noValidate
      className="rounded-[18px] border border-line bg-surface p-7 shadow-[0_8px_28px_rgba(0,0,0,0.06)] phone:p-5"
    >
      <h2 className="text-xl">Send us a message</h2>
      <p className="mt-1 text-sm text-mute">All four fields are needed so we can reply.</p>

      {!canSend && (
        <div className="mt-5 flex gap-3 rounded-[14px] border border-line bg-soft p-4 text-sm">
          <Info size={18} className="mt-0.5 shrink-0 text-brand" aria-hidden="true" />
          <p>
            Sending is not switched on for this site yet, so a message written here cannot be delivered. You can still
            use the options beside this form.
          </p>
        </div>
      )}

      <div className="mt-6 space-y-5">
        <div className="grid grid-cols-2 gap-5 phone:grid-cols-1">
          <Field id="contact-name" label="Your name" error={errors.name}>
            <input
              id="contact-name"
              type="text"
              autoComplete="name"
              maxLength={CONTACT_LIMITS.nameMax + 20}
              value={values.name}
              onChange={(e) => set('name', e.target.value)}
              className={inputClass(!!errors.name)}
              {...describedBy('contact-name', false, errors.name)}
            />
          </Field>
          <Field id="contact-email" label="Your email" error={errors.email}>
            <input
              id="contact-email"
              type="email"
              autoComplete="email"
              inputMode="email"
              maxLength={CONTACT_LIMITS.emailMax + 20}
              value={values.email}
              onChange={(e) => set('email', e.target.value)}
              className={inputClass(!!errors.email)}
              {...describedBy('contact-email', false, errors.email)}
            />
          </Field>
        </div>

        <Field id="contact-subject" label="Subject" error={errors.subject}>
          <input
            id="contact-subject"
            type="text"
            maxLength={CONTACT_LIMITS.subjectMax + 20}
            value={values.subject}
            onChange={(e) => set('subject', e.target.value)}
            className={inputClass(!!errors.subject)}
            {...describedBy('contact-subject', false, errors.subject)}
          />
        </Field>

        <Field
          id="contact-message"
          label="Message"
          error={errors.message}
          hint={`${values.message.trim().length} of ${CONTACT_LIMITS.messageMax} characters. Please do not include sensitive details here: use the case form for those.`}
        >
          <textarea
            id="contact-message"
            rows={6}
            value={values.message}
            onChange={(e) => set('message', e.target.value)}
            className={`${inputClass(!!errors.message)} resize-y`}
            {...describedBy('contact-message', true, errors.message)}
          />
        </Field>
      </div>

      {outcome?.kind === 'handed-over' && (
        <div role="status" className="mt-5 rounded-[14px] border border-ok/40 bg-ok-soft p-4 text-sm">
          <p className="font-semibold">Your email app should be opening with your message ready.</p>
          <p className="mt-1">
            Nothing has been sent yet: press Send in your email app.
            {SITE.contactEmail && (
              <>
                {' '}
                If it did not open, write to{' '}
                <a href={`mailto:${SITE.contactEmail}`} className="font-semibold text-brand hover:underline">
                  {SITE.contactEmail}
                </a>
                .
              </>
            )}
          </p>
        </div>
      )}

      {outcome?.kind === 'not-sent' && (
        <div role="alert" className="mt-5 flex gap-3 rounded-[14px] border border-red-300 bg-red-50 p-4 text-sm text-red-800">
          <TriangleAlert size={18} className="mt-0.5 shrink-0" aria-hidden="true" />
          <p>{outcome.reason}</p>
        </div>
      )}

      <div className="mt-6 flex flex-wrap items-center gap-4">
        <Button type="submit" variant="primary" className="inline-flex items-center gap-2">
          <Send size={16} aria-hidden="true" />
          {canSend ? 'Open in my email app' : 'Send message'}
        </Button>
        {canSend && (
          <p className="text-xs text-mute">This opens your email app. Nothing is sent until you press Send there.</p>
        )}
      </div>
    </form>
  )
}

/** `/contact`: how to reach the organisation, and a message form that is honest about what it can do. */
export default function ContactPage() {
  useDocumentTitle('Contact')

  return (
    <>
      <PageHero eyebrow="Contact" title="We would like to hear from you">
        Questions about CaseDira, about working with it, or about joining the team: write to us here.
      </PageHero>

      <section className="py-16 phone:py-10">
        <Container className="grid grid-cols-[0.9fr_1.1fr] items-start gap-8 tablet:grid-cols-1">
          <ContactDetails />
          <ContactForm />
        </Container>
      </section>
    </>
  )
}
