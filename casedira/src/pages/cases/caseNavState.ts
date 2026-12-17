/**
 * Router state `NewCasePage` leaves for the page it opens, so the case can say "opened" once.
 * (Router state, the same mechanism as the sign-in return path: it rides in the history entry, not in Web Storage.)
 */
export const NEW_CASE_STATE = { justOpened: true } as const

/** Is this location state the one `NewCasePage` sends? Anything else is not. */
export function justOpenedFrom(state: unknown): boolean {
  return !!state && typeof state === 'object' && (state as { justOpened?: unknown }).justOpened === true
}
