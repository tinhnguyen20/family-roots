import { randomUUID } from 'node:crypto'
import { createRedisClient } from '../ws/redisRelay.js'
import type { DrainLease } from './walDrain.js'

/**
 * The production adapter at the drain's lease seam: one instance drains, the
 * rest stand by until its lease lapses.
 *
 * **Fails open.** An unreachable Redis grants the lease rather than withholding
 * it, because the alternative is a WAL that stops materializing entirely. With
 * one instance that is simply correct; with several and Redis down, the relay is
 * already broken so collaboration is degraded anyway, and what duplicate drains
 * cost is exactly what they cost before this lease existed. Same bargain env.ts
 * strikes for the relay: degrade, don't refuse to run.
 *
 * The renewal below reads the owner and then writes, which is not atomic. Losing
 * that race means two drainers for one lease interval — again, the old
 * behavior — so it is not worth a Lua script.
 *
 * The lease is renewed on its own timer rather than only when a cycle asks for
 * it. That decouples two things a single TTL otherwise has to satisfy at once:
 * it must outlive the longest drain cycle, or a second instance starts on rows
 * the first is still working through; and it must be short, because an
 * ungracefully killed holder stalls every other instance's drain until it
 * lapses. With a timer keeping it alive independently of cycle length, the TTL
 * only has to answer the second question.
 *
 * The purge takes one too, under its own key. Failing open is safe for its
 * deletes: each account is purged under its row lock, so two purges at once
 * cannot both delete it. Its reminders have no such lock: with several
 * instances and Redis unreachable, an account can be sent two, and the second
 * one's link voids the first's.
 */
export function createRedisDrainLease(opts: {
  ttlMs: number
  instanceId?: string
  /** One key per job: the WAL drain's is the default, the purge has its own. */
  key?: string
  /** What the job is called in the log. */
  name?: string
}): DrainLease {
  const instanceId = opts.instanceId ?? randomUUID()
  const key = opts.key ?? 'walDrain:leader'
  const name = opts.name ?? 'drain'
  const redis = createRedisClient('lease')
  let held = false
  let failedOpen = false
  let renewTimer: ReturnType<typeof setInterval> | null = null

  function stopRenewing() {
    if (!renewTimer) return
    clearInterval(renewTimer)
    renewTimer = null
  }

  function startRenewing() {
    if (renewTimer) return
    renewTimer = setInterval(() => {
      void (async () => {
        try {
          // Only while it is still ours. A lease that lapsed and was taken by
          // somebody else must not be stolen back by a stale timer.
          if ((await redis.get(key)) === instanceId) {
            await redis.set(key, instanceId, 'PX', opts.ttlMs)
          } else {
            held = false
            stopRenewing()
          }
        } catch {
          // Leave it to the next acquire, which decides whether to fail open.
        }
      })()
    }, Math.max(200, Math.floor(opts.ttlMs / 3)))
    if (typeof (renewTimer as { unref?: () => void }).unref === 'function') {
      (renewTimer as { unref: () => void }).unref()
    }
  }

  return {
    async acquire() {
      try {
        const taken = await redis.set(key, instanceId, 'PX', opts.ttlMs, 'NX')
        if (taken === 'OK') {
          if (!held) console.log(`[worker] ${name} lease acquired`)
          held = true
          startRenewing()
        } else if ((await redis.get(key)) === instanceId) {
          await redis.set(key, instanceId, 'PX', opts.ttlMs)
          held = true
          startRenewing()
        } else {
          if (held) console.log(`[worker] ${name} lease lost`)
          held = false
          stopRenewing()
        }
        if (failedOpen) {
          console.log(`[worker] ${name} lease reachable again`)
          failedOpen = false
        }
        return held
      } catch (err) {
        if (!failedOpen) {
          console.error(`[worker] ${name} lease unreachable, going ahead anyway:`, err)
          failedOpen = true
        }
        held = true
        return true
      }
    },

    async release() {
      stopRenewing()
      try {
        if ((await redis.get(key)) === instanceId) await redis.del(key)
      } catch {
        // Nothing to do: the lease expires on its own.
      }
      held = false
    },
  }
}
