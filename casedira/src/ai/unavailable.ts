import type { AiAssistant } from './types.ts'

/** Thrown by the placeholder assistant. The screen never shows it as a failure: it shows "not connected". */
export class AiUnavailableError extends Error {
  constructor() {
    super('The AI service is not connected yet.')
    this.name = 'AiUnavailableError'
  }
}

/**
 * The assistant used while no AI service exists. It answers nothing and invents nothing: every call
 * rejects. The screen checks `connected` first, so these only run if something calls them by mistake.
 */
export const unavailableAssistant: AiAssistant = {
  connected: false,
  ask: () => Promise.reject(new AiUnavailableError()),
  summarizeCase: () => Promise.reject(new AiUnavailableError()),
  insights: () => Promise.reject(new AiUnavailableError()),
}
