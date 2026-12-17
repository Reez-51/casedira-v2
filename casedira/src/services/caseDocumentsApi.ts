import { http } from '../http'
import { createCaseDocumentsApi } from './caseDocuments.ts'

export const caseDocumentsApi = createCaseDocumentsApi(http)
