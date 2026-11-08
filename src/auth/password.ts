/**
 * The length a password has to be, checked before it is sent.
 *
 * These mirror checkPasswordRules in server/src/lib/password.ts. Nothing is
 * shared between the client and the server here — separate tsconfigs, separate
 * package.json — so the duplication is deliberate: change one, change the other.
 * What it buys is "use at least 12 characters" under the box as you type rather
 * than after a round trip.
 *
 * Only the length rules are here. The server also refuses common passwords and
 * the account's own email address; the common-password list stays on the server
 * and is never shipped to the browser, so those refusals come back from it.
 *
 * Pure, so it can be tested without rendering anything.
 */

export const MIN_PASSWORD = 12
export const MAX_PASSWORD = 128

export type PasswordLengthResult = { ok: true } | { ok: false; error: string }

/**
 * Counted in code points after Unicode NFKC, as the server counts: NFKC is what
 * it checks and what it hashes, so "é" typed as e plus an accent is one
 * character, and an emoji is one, not the two halves JavaScript stores.
 *
 * Not trimmed: a space is a character like any other in a password, and the
 * server counts it too.
 */
export function checkPasswordLength(raw: string): PasswordLengthResult {
  const length = [...raw.normalize('NFKC')].length
  if (length < MIN_PASSWORD) return { ok: false, error: `use at least ${MIN_PASSWORD} characters` }
  if (length > MAX_PASSWORD) return { ok: false, error: `keep it to ${MAX_PASSWORD} characters` }
  return { ok: true }
}
