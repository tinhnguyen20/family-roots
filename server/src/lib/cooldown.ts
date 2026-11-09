/**
 * One go per key per `windowMs`, kept in memory per instance like the OTP
 * cooldown. The forgot-password route keys it by the address typed, so it
 * holds whether or not that address has an account.
 *
 * Only keys still cooling down are kept: anything can be typed as a key, and a
 * map of every one ever seen would grow for as long as the process runs.
 *
 * Pure, with the clock passed in, so it is unit-tested without waiting.
 */
export function createCooldown(windowMs: number, now: () => number = Date.now) {
  // Insertion order is the order the windows started in, because a key is only
  // added once its earlier window has gone, so the ones that have run out are
  // always at the front.
  const startedAt = new Map<string, number>()

  function forgetRunOut(t: number) {
    for (const [key, at] of startedAt) {
      if (t - at < windowMs) break
      startedAt.delete(key)
    }
  }

  return {
    /** True, starting the key's window, if it has had no go within the window; false, changing nothing, if it has. */
    take(key: string): boolean {
      const t = now()
      forgetRunOut(t)
      if (startedAt.has(key)) return false
      startedAt.set(key, t)
      return true
    },
    /** How many keys are cooling down, as of the last go. */
    size: () => startedAt.size,
  }
}
