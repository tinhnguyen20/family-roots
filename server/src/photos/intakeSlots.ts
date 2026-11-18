/**
 * How many photo intakes one instance runs at once. Image work shares Node's thread
 * pool with password hashing, so unbounded intakes would slow sign-in. An upload that
 * finds every slot busy waits up to `waitMs` for one; past that it is turned away, and
 * the route answers 503 with when to try again.
 *
 * Per instance, in memory, on purpose: what it bounds is this process's CPU.
 */

/** Gives the slot back. Calling it more than once frees it once. */
export type ReleaseSlot = () => void

export interface IntakeSlots {
  /** A slot, or null when none came free within `waitMs`. Waiters are served in order. */
  acquire(waitMs: number): Promise<ReleaseSlot | null>
}

export function createIntakeSlots(slots: number): IntakeSlots {
  let free = slots
  const waiting: ((release: ReleaseSlot) => void)[] = []

  function grant(): ReleaseSlot {
    let released = false
    return () => {
      if (released) return
      released = true
      const next = waiting.shift()
      if (next) next(grant())
      else free++
    }
  }

  return {
    acquire(waitMs) {
      if (free > 0) {
        free--
        return Promise.resolve(grant())
      }
      return new Promise((resolve) => {
        const take = (release: ReleaseSlot) => {
          clearTimeout(timer)
          resolve(release)
        }
        const timer = setTimeout(() => {
          waiting.splice(waiting.indexOf(take), 1)
          resolve(null)
        }, waitMs)
        waiting.push(take)
      })
    },
  }
}
