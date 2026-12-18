import LegalDocument from '../../../component/site/LegalDocument'
import { useDocumentTitle } from '../../../hooks/useDocumentTitle'
import { TERMS } from '../../../site/legal'

/** `/terms` */
export default function TermsPage() {
  useDocumentTitle('Terms and conditions')
  return <LegalDocument doc={TERMS} />
}
