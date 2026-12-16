import { pageItems } from '../pagination'
import Button from './Button'

/**
 * Previous / numbered pages / Next for a list the server has already paged. It only reports the
 * page the user picked; `page` and `totalPages` come from the server's `pagination`.
 * On a phone the numbers are replaced by "Page X of Y" so the controls fit and stay tappable.
 */
export default function Pagination({
  page,
  totalPages,
  onChange,
  label = 'Pagination',
}: {
  page: number
  totalPages: number
  onChange: (page: number) => void
  label?: string
}) {
  if (totalPages <= 1) return null

  return (
    <nav aria-label={label} className="mt-6 flex items-center justify-center gap-1.5">
      <Button disabled={page <= 1} onClick={() => onChange(page - 1)}>
        Previous
      </Button>

      <ul className="flex items-center gap-1.5 phone:hidden">
        {pageItems(page, totalPages).map((item, index) =>
          item === null ? (
            <li key={`gap-${index}`} aria-hidden="true" className="px-1 text-mute">
              …
            </li>
          ) : (
            <li key={item}>
              <button
                type="button"
                aria-label={`Page ${item}`}
                aria-current={item === page ? 'page' : undefined}
                className="grid size-9 place-items-center rounded-[10px] border border-line bg-surface tabular-nums hover:border-brand aria-[current=page]:border-primary aria-[current=page]:bg-primary aria-[current=page]:font-semibold aria-[current=page]:text-white"
                onClick={() => onChange(item)}
              >
                {item}
              </button>
            </li>
          ),
        )}
      </ul>

      <span className="hidden px-2 text-sm text-mute phone:inline">
        Page {page} of {totalPages}
      </span>

      <Button disabled={page >= totalPages} onClick={() => onChange(page + 1)}>
        Next
      </Button>
    </nav>
  )
}
