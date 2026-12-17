import { useState } from 'react'
import PageHeader from '../../component/PageHeader'
import Button from '../../component/Button'
import { PATHS } from '../../routes'

interface IntakeLink {
  title: string
  description: string
  path: string
}

/** The public forms and their status checks: each is a page of this app that needs no login. */
const LINKS: readonly IntakeLink[] = [
  {
    title: 'Submit a case',
    description: 'For a person who needs legal help. They fill in the form and keep a reference and access code.',
    path: PATHS.submit,
  },
  {
    title: 'Check on a submission',
    description: 'Where that person looks up how their submission is going, with the reference and access code.',
    path: PATHS.submitStatus,
  },
  {
    title: 'Apply to become a paralegal',
    description: 'For a person who wants to join as a paralegal.',
    path: PATHS.apply,
  },
  {
    title: 'Check on an application',
    description: 'Where an applicant looks up, or withdraws, their application.',
    path: PATHS.applyStatus,
  },
]

function LinkCard({ link }: { link: IntakeLink }) {
  const [copied, setCopied] = useState<'idle' | 'done' | 'failed'>('idle')
  // The address people should be given: this site's own origin plus the page.
  const url = `${window.location.origin}${link.path}`
  const inputId = `intake-${link.path.replaceAll('/', '-')}`

  async function copy() {
    try {
      await navigator.clipboard.writeText(url)
      setCopied('done')
    } catch {
      // No clipboard permission (or an insecure context): the address is in the box, selected for copying.
      document.getElementById(inputId)?.focus()
      ;(document.getElementById(inputId) as HTMLInputElement | null)?.select()
      setCopied('failed')
    }
  }

  return (
    <li className="rounded-[16px] border border-line bg-surface p-4">
      <h2 className="text-lg font-semibold">{link.title}</h2>
      <p className="mt-1 text-sm text-mute">{link.description}</p>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <label htmlFor={inputId} className="sr-only">
          Address of “{link.title}”
        </label>
        <input
          id={inputId}
          readOnly
          value={url}
          onFocus={(e) => e.currentTarget.select()}
          className="min-w-0 flex-1 rounded-[10px] border border-line bg-soft px-3 py-2 text-sm"
        />
        <Button variant="primary" onClick={copy}>
          Copy link
        </Button>
        <a
          href={link.path}
          target="_blank"
          rel="noopener noreferrer"
          className="rounded-[10px] border border-line bg-surface px-3.5 py-2 hover:border-brand"
        >
          Open<span className="sr-only"> “{link.title}” in a new tab</span>
        </a>
      </div>

      <p role="status" className="mt-2 min-h-5 text-sm">
        {copied === 'done' && <span className="text-ok">Link copied.</span>}
        {copied === 'failed' && <span className="text-mute">Could not copy automatically: the link is selected, press Ctrl+C.</span>}
      </p>
    </li>
  )
}

/**
 * The addresses to give to the public: the case-submission form, the paralegal application and the two
 * pages where they check on what they sent. There is no endpoint behind this page: the forms themselves
 * are the product, so this only shows (and copies) their addresses.
 */
export default function IntakeLinksPage() {
  return (
    <>
      <PageHeader
        title="Intake links"
        description="Share these addresses with the public. None of them needs a login."
      />
      <ul className="grid grid-cols-2 gap-4 tablet:grid-cols-1">
        {LINKS.map((link) => (
          <LinkCard key={link.path} link={link} />
        ))}
      </ul>
    </>
  )
}
