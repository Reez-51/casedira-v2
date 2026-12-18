import { useNavigate } from 'react-router-dom'
import Button from '../component/Button'
import EmptyState from '../component/EmptyState'
import { PATHS } from '../routes'
import { useApp } from '../state/AppContext'

/**
 * The 404 page: an unknown URL, or an id in the URL that can't be a real one. It adapts to who is
 * looking: signed-in staff get it inside the app shell (see App.tsx), everyone else outside it.
 */
export default function NotFound() {
  const navigate = useNavigate()
  const { authenticated } = useApp()

  return (
    <EmptyState>
      <h2 className="text-2xl text-ink">Page not found</h2>
      <p className="my-3.5">
        We can't find that page. The link may be wrong or out of date.
      </p>
      <Button
        variant="primary"
        onClick={() => navigate(authenticated ? PATHS.dashboard : PATHS.landing)}
      >
        {authenticated ? 'Back to dashboard' : 'Back to the home page'}
      </Button>
    </EmptyState>
  )
}
