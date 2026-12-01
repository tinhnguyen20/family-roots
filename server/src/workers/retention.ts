/**
 * Retention: deletes edit history and photos nothing needs any more, so the database
 * stops growing with every edit ever made.
 *
 *   events — PROCESSED EventLog rows older than the window. Nothing in the app reads a
 *            processed event; they were kept only so a deletion could be replayed back.
 *            A delete now carries its own snapshot (see DeletedRows in treeEvent.ts), so
 *            anything deleted inside the window can still be restored. PENDING rows are
 *            the drain's and FAILED rows are unapplied edits someone has to look at:
 *            neither is ever touched.
 *   photos — photos older than the window that no person shows and no remaining event
 *            names. Pruned after the events, so "remaining" means inside the window: a
 *            person deleted last week still has the photo their snapshot points at.
 *
 * Only decisions live here, as in the purge: the store holds the SQL, the lease picks
 * one instance, the clock says when now is.
 */

import type { DrainLease } from './walDrain.js'
import { parseWorkerMode, type PurgeMode } from './purge.js'

export interface RetentionStore {
  /**
   * Delete PROCESSED events created before `cutoff`, in batches of `batch`, until none
   * are left. Resolves to how many went.
   */
  pruneEvents(cutoff: Date, batch: number): Promise<number>
  /**
   * Delete photos created before `cutoff` that no person in their tree shows and no
   * EventLog row of their tree names. Resolves to how many went.
   */
  prunePhotos(cutoff: Date): Promise<number>
  /** What pruneEvents would delete at `cutoff`. Reads only. */
  countEvents(cutoff: Date): Promise<number>
  /** What prunePhotos would delete at `cutoff` once the events had gone. Reads only. */
  countPhotos(cutoff: Date): Promise<number>
}

/** `on` deletes, `dry-run` logs what `on` would delete, `off` does nothing. */
export type RetentionMode = PurgeMode

/** The RETENTION_MODE setting. Unset is `on`; anything else that is not a mode stops the server. */
export function parseRetentionMode(raw: string | undefined): RetentionMode {
  return parseWorkerMode('RETENTION_MODE', raw)
}

export interface RetentionOptions {
  store: RetentionStore
  lease: DrainLease
  mode: RetentionMode
  clock: () => Date
  /** How many days of processed history and unreferenced photos to keep. */
  retentionDays: number
  /** Events deleted per statement, so a first run on a big table never holds one long lock. */
  batch?: number
  log(line: string): void
}

export interface Retention {
  /** One pass. Exposed so tests can step the loop instead of waiting on it. */
  runCycle(): Promise<void>
}

const DAY_MS = 24 * 60 * 60 * 1000
const DEFAULT_BATCH = 5000

/** The oldest moment still kept: anything created before it may go. */
export function retentionCutoff(now: Date, retentionDays: number): Date {
  return new Date(now.getTime() - retentionDays * DAY_MS)
}

const count = (n: number, noun: string) => `${n} ${noun}${n === 1 ? '' : 's'}`

export function createRetention(opts: RetentionOptions): Retention {
  const { store, log } = opts
  const batch = opts.batch ?? DEFAULT_BATCH

  if (!(opts.retentionDays > 0)) {
    // Zero would prune an event the moment it was processed, and its delete snapshot with it.
    throw new Error(`HISTORY_RETENTION_DAYS must be more than 0, got: ${opts.retentionDays}`)
  }

  async function dryRun(cutoff: Date): Promise<void> {
    const [events, photos] = await Promise.all([store.countEvents(cutoff), store.countPhotos(cutoff)])
    // Said every cycle, so a quiet dry-run can be told apart from one that is not running.
    log(
      `[retention] dry-run: would delete ${count(events, 'event')} and ${count(photos, 'photo')}` +
        ` from before ${cutoff.toISOString()}`,
    )
  }

  return {
    async runCycle() {
      if (opts.mode === 'off') return
      if (!(await opts.lease.acquire())) return
      const cutoff = retentionCutoff(opts.clock(), opts.retentionDays)
      if (opts.mode === 'dry-run') return dryRun(cutoff)

      // Events first, so the photo step judges references against what is left.
      // A failure in one step holds up nothing else: both are retried next cycle.
      try {
        const events = await store.pruneEvents(cutoff, batch)
        if (events > 0) log(`[retention] deleted ${count(events, 'event')} from before ${cutoff.toISOString()}`)
      } catch (err) {
        log(`[retention] pruning events failed: ${String(err)}`)
      }
      try {
        const photos = await store.prunePhotos(cutoff)
        if (photos > 0) log(`[retention] deleted ${count(photos, 'unreferenced photo')}`)
      } catch (err) {
        log(`[retention] pruning photos failed: ${String(err)}`)
      }
    },
  }
}

/**
 * Runs retention until the returned stop function is called. Cycles never overlap:
 * the next one is scheduled when the last has settled.
 */
export function startRetention(opts: RetentionOptions & { intervalMs: number }): () => Promise<void> {
  const retention = createRetention(opts)
  let timer: ReturnType<typeof setTimeout> | null = null
  let running: Promise<void> = Promise.resolve()
  let stopped = false

  const tick = () => {
    running = retention
      .runCycle()
      .catch((err) => opts.log(`[retention] cycle error: ${String(err)}`))
      .finally(() => {
        if (!stopped) timer = setTimeout(tick, opts.intervalMs)
      })
  }

  timer = setTimeout(tick, opts.intervalMs)
  opts.log(`[retention] started in ${opts.mode} mode, keeping ${count(opts.retentionDays, 'day')}`)

  return async () => {
    stopped = true
    if (timer) clearTimeout(timer)
    await running
    await opts.lease.release()
  }
}
