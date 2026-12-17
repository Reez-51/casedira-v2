import type { AiAssistant } from './types.ts'
import { unavailableAssistant } from './unavailable.ts'

/**
 * THE ONE PLACE an AI service is plugged in.
 *
 * Today: no service exists, so this is the "not connected" assistant and the dashboard card says so.
 * To connect one, write an `AiAssistant` (see `types.ts`) that calls the CaseDira backend (through the
 * `http` client, so the token, errors and timeouts behave like every other call) and export it here.
 * Nothing else in the app needs to change. `docs/ai-assistant.md` has the proposed contract.
 */
export const assistant: AiAssistant = unavailableAssistant
