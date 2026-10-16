import type { DrainLease } from '../../src/workers/walDrain.js'

/**
 * A lease only one holder can have at a time, shared by however many drains the
 * test spins up. `createFakeLeases(2)` is two instances contending for one.
 */
export function createFakeLeases(count: number): DrainLease[] {
  let holder: number | null = null
  return Array.from({ length: count }, (_unused, index) => ({
    async acquire() {
      if (holder === null) holder = index
      return holder === index
    },
    async release() {
      if (holder === index) holder = null
    },
  }))
}

/** A lease nobody can take — stands in for another instance already draining. */
export const deniedLease: DrainLease = {
  acquire: async () => false,
  release: async () => {},
}

/** What the Redis adapter degrades to when Redis is unreachable. */
export const failOpenLease: DrainLease = {
  acquire: async () => true,
  release: async () => {},
}
