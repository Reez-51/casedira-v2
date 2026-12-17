/*
 * THE seam between the dashboard and an AI service.
 *
 * STATUS: no AI service exists. The backend's OpenAPI document has no assistant, chat, summary or insight
 * endpoint, so nothing in the app produces AI text. `assistant.ts` hands the screen the "not connected"
 * implementation, and the screen says so. Everything below is the SHAPE a real service would fill in;
 * it is a proposal, not an existing API.
 *
 * Privacy, by design:
 *  - The browser sends a question the person typed, and case IDS. It never sends case contents, notes,
 *    safety details or parties. A real service must look the case up itself, on the server, with the
 *    signed-in person's own permissions, so the AI can never see more than the person may.
 *  - Whether case data may go to an external AI provider at all is a data-protection decision for the
 *    organisation (these are legal matters, some involve safety), not something this code decides.
 *
 * Output is untrusted text: the screen renders it as plain text (never as HTML) and labels it
 * "AI-generated". Case ids in a reply are checked to be real ids before they become links.
 */

/** One turn of the conversation, as the service needs it. */
export interface AiMessage {
  role: 'user' | 'assistant'
  text: string
}

/** A case an answer refers to; the screen turns it into a link. */
export interface AiCaseLink {
  id: string
  reference?: string
}

export interface AiAnswer {
  text: string
  cases?: AiCaseLink[]
}

export interface AiSummary {
  caseId: string
  text: string
}

export interface AiInsight {
  id: string
  title: string
  text: string
  cases?: AiCaseLink[]
}

export interface AiAssistant {
  /**
   * `false` = no service is connected. The screen then shows that, disables the question box and never
   * calls the three methods below.
   */
  readonly connected: boolean
  /** Answer a question in plain words. `history` is the recent conversation (the person's own words and earlier answers). */
  ask(question: string, history: readonly AiMessage[], signal?: AbortSignal): Promise<AiAnswer>
  /** A short summary of ONE case, by id. */
  summarizeCase(caseId: string, signal?: AbortSignal): Promise<AiSummary>
  /** Observations across the person's caseload. */
  insights(signal?: AbortSignal): Promise<readonly AiInsight[]>
}
