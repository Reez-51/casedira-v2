import { useParams } from 'react-router-dom'
import SubmissionDesk from './SubmissionDesk'

/**
 * `/submissions/:submissionId`: one submission in full (`GET /submissions/{id}`), with the triage forms.
 * The id is checked by the route guard (a malformed one is a 404 before this renders). Keyed by the id,
 * so moving to another submission starts with a clean screen: no notice or form from the last one.
 */
export default function SubmissionPage() {
  const { submissionId = '' } = useParams()
  return <SubmissionDesk key={submissionId} id={submissionId} />
}
