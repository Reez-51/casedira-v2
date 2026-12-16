import { NavLink, Outlet, useParams } from 'react-router-dom'
import { CASE_SECTIONS } from '../routes'

/**
 * The nested layout of /cases/:caseId: a heading and the case's sections as tabs, with the
 * section itself in the <Outlet />. The sections are the case sub-resources the API documents.
 */
export default function CaseLayout() {
  const { caseId } = useParams()

  return (
    <>
      <div className="mt-[26px] mb-5">
        <h1 className="text-[34px] phone:text-[26px]">Case</h1>
        <p className="mt-1 text-sm break-all text-mute">{caseId}</p>
      </div>

      <nav aria-label="Case sections" className="flex flex-wrap gap-2">
        {CASE_SECTIONS.map((section) => (
          <NavLink
            key={section.slug}
            // The overview is the layout's own path; the others are relative to it.
            to={section.slug || '.'}
            end
            className="rounded-full border border-mute/50 bg-surface px-4 py-1.5 text-sm hover:border-brand aria-[current=page]:border-primary aria-[current=page]:bg-primary aria-[current=page]:font-semibold aria-[current=page]:text-white"
          >
            {section.label}
          </NavLink>
        ))}
      </nav>

      <div className="mt-5">
        <Outlet />
      </div>
    </>
  )
}
