/**
 * The rules a display name has to satisfy, checked before it is sent.
 *
 * These mirror updateMeSchema in server/src/lib/validation.ts. Nothing is shared
 * between the client and the server here — separate tsconfigs, separate
 * package.json — so the duplication is deliberate: change one, change the other.
 * What it buys is an error under the edit box as you type rather than after a
 * round trip.
 *
 * Pure, so it can be tested without rendering anything.
 */

export const MAX_DISPLAY_NAME = 40

export type DisplayNameResult =
  | { ok: true; name: string }
  | { ok: false; error: string }

/** True when every character is one a browser will actually render. */
function hasNoControlCharacters(value: string): boolean {
  for (const char of value) {
    const code = char.codePointAt(0)!
    if (code < 0x20 || code === 0x7f) return false
  }
  return true
}

/**
 * Returns the *trimmed* name on success, which is what the caller must send:
 * the server trims too, so sending the raw draft leaves the box showing
 * something the account is not actually called.
 */
export function validateDisplayName(raw: string): DisplayNameResult {
  const name = raw.trim()
  if (name.length === 0) return { ok: false, error: 'A name cannot be blank' }
  if (name.length > MAX_DISPLAY_NAME) {
    return { ok: false, error: `Keep it to ${MAX_DISPLAY_NAME} characters` }
  }
  if (!hasNoControlCharacters(name)) {
    return { ok: false, error: 'That name contains a character that cannot be displayed' }
  }
  return { ok: true, name }
}
