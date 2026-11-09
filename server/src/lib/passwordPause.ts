/**
 * The per-account pause on password sign-in. Ten wrong passwords in a row and
 * the account answers 429 to every password for 15 minutes, right or wrong. A
 * correct password, a reset, or the 15 minutes passing clears it. Phone
 * sign-in never looks at it.
 *
 * Stored on the account (failedPasswordAttempts, passwordPausedUntil) rather
 * than in a per-instance limiter, so it holds across instances.
 *
 * Pure: lib/passwordAttempt.ts reads the columns under the account's row lock
 * and writes back what these return.
 */

export const PAUSE_AFTER_WRONG = 10
export const PAUSE_MS = 15 * 60 * 1000

export interface PauseState {
  failedPasswordAttempts: number
  passwordPausedUntil: Date | null
}

/** What a correct password and a reset write. */
export const PAUSE_CLEARED: PauseState = { failedPasswordAttempts: 0, passwordPausedUntil: null }

export function isPaused(state: PauseState, now: Date): boolean {
  return state.passwordPausedUntil !== null && state.passwordPausedUntil > now
}

/**
 * The state after one more wrong password at `now`. One that arrives while
 * paused changes nothing, so it cannot stretch the pause. A pause that has run
 * out counts as cleared, so the next pause takes ten more.
 */
export function afterWrongPassword(state: PauseState, now: Date): PauseState {
  if (isPaused(state, now)) return state
  const ranOut = state.passwordPausedUntil !== null
  const failedPasswordAttempts = (ranOut ? 0 : state.failedPasswordAttempts) + 1
  if (failedPasswordAttempts < PAUSE_AFTER_WRONG) return { failedPasswordAttempts, passwordPausedUntil: null }
  return { failedPasswordAttempts, passwordPausedUntil: new Date(now.getTime() + PAUSE_MS) }
}
