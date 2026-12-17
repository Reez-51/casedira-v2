import { useParams } from 'react-router-dom'
import ApplicationDesk from './ApplicationDesk'

/**
 * `/applications/:applicationId`: one application in full (`GET /applications/{id}`), with the review
 * forms and the invitation. The id is checked by the route guard (a malformed one is a 404 before this
 * renders). Keyed by the id, so moving to another application starts with a clean screen.
 */
export default function ApplicationPage() {
  const { applicationId = '' } = useParams()
  return <ApplicationDesk key={applicationId} id={applicationId} />
}
