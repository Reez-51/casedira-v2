import LegalDocument from '../../../component/site/LegalDocument'
import { useDocumentTitle } from '../../../hooks/useDocumentTitle'
import { PRIVACY } from '../../../site/legal'

/** `/privacy-policy` */
export default function PrivacyPage() {
  useDocumentTitle('Privacy policy')
  return <LegalDocument doc={PRIVACY} />
}
