/**
 * The per-person upload limit: at most `perWindow` stored photos in any `windowMs`.
 *
 * Counted from the Photo table (by uploader and creation time), not in an instance's
 * memory, so it holds however many instances run. The route reads the uploader's
 * newest `perWindow` photos created inside the window; this decides. Pure.
 */

export type UploadAllowance = { allowed: true } | { allowed: false; retryAfterSeconds: number }

export interface UploadWindow {
  perWindow: number
  windowMs: number
  now: Date
}

/** `recent`: the uploader's photos created within the window, newest first. */
export function uploadAllowance(recent: readonly Date[], window: UploadWindow): UploadAllowance {
  if (recent.length < window.perWindow) return { allowed: true }
  // One more is allowed once the limit-th newest has left the window.
  const pivot = recent[window.perWindow - 1]
  const freeAt = pivot ? pivot.getTime() + window.windowMs : window.now.getTime() + window.windowMs
  const seconds = Math.ceil((freeAt - window.now.getTime()) / 1000)
  return { allowed: false, retryAfterSeconds: Math.max(1, seconds) }
}
