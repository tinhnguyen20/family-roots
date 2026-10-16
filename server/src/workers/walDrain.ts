/**
 * Drains the EventLog WAL (Write Ahead Log) into Postgres.
 *
 * Two things sit behind seams here, and both exist because this loop used to run
 * on every instance with nothing to stop them treading on each other:
 *
 *   lease  — who may drain right now. One drainer keeps today's ordering
 *            semantics exactly; N drainers with no claim did the same work twice
 *            and could leave a PROCESSED row marked FAILED.
 *   store  — where events come from and what applying one means. The Prisma
 *            adapter is production; the in-memory one is how this loop is tested
 *            without a database.
 *
 * Ordering: per tree, in createdAt order. Across trees, order is meaningless —
 * two trees share nothing — so trees are drained concurrently, which is where
 * the throughput comes from.
 */

export interface StoredWalEvent {
  id: string
  treeId: string
  payload: unknown
}

export interface WalStore {
  /** Trees with pending events, the longest-waiting first. */
  pendingTrees(limit: number): Promise<string[]>
  /** One tree's pending events, oldest first. */
  pendingFor(treeId: string, limit: number): Promise<StoredWalEvent[]>
  /** Project into Postgres and mark PROCESSED, atomically. */
  apply(event: StoredWalEvent): Promise<void>
  markFailed(eventId: string, reason: string): Promise<void>
  /** Bump the tree's updatedAt. Called once per batch, not once per event. */
  touchTree(treeId: string): Promise<void>
}

export interface DrainLease {
  /** Whether this instance may drain right now. */
  acquire(): Promise<boolean>
  release(): Promise<void>
}

export interface WalDrainOptions {
  store: WalStore
  lease: DrainLease
  treesPerCycle: number
  eventsPerTree: number
}

export interface WalDrain {
  /** One pass. Exposed so tests can step the loop instead of waiting on it. */
  runCycle(): Promise<void>
}

export function createWalDrain(opts: WalDrainOptions): WalDrain {
  const { store, lease, treesPerCycle, eventsPerTree } = opts

  async function drainTree(treeId: string): Promise<void> {
    const events = await store.pendingFor(treeId, eventsPerTree)
    if (events.length === 0) return

    let applied = 0
    for (const event of events) {
      try {
        await store.apply(event)
        applied += 1
      } catch (err) {
        // One bad event does not stop the ones behind it, which is how this
        // behaved before: it is parked as FAILED and stays recoverable.
        console.error(`[worker] failed to process event ${event.id}:`, err)
        await store.markFailed(event.id, String(err))
      }
    }

    // Once for the batch. Every event used to write this same row inside its own
    // transaction — N-1 wasted writes, and the row two drainers contended over.
    // The cost of it being outside the event's transaction is that a crash here
    // leaves updatedAt behind by one batch, which only affects dashboard order.
    if (applied > 0) await store.touchTree(treeId)
  }

  return {
    async runCycle() {
      if (!(await lease.acquire())) return
      const treeIds = await store.pendingTrees(treesPerCycle)
      if (treeIds.length === 0) return
      // Concurrent across trees, serial within one.
      await Promise.all(treeIds.map(drainTree))
    },
  }
}

/**
 * Runs the drain until the returned stop function is called. Cycles never
 * overlap: the next one is scheduled when the last has settled.
 */
export function startWalDrain(opts: WalDrainOptions & { intervalMs: number }): () => Promise<void> {
  const drain = createWalDrain(opts)
  let timer: ReturnType<typeof setTimeout> | null = null
  let running: Promise<void> = Promise.resolve()
  let stopped = false

  const tick = () => {
    running = drain
      .runCycle()
      .catch((err) => console.error('[worker] cycle error:', err))
      .finally(() => {
        if (!stopped) timer = setTimeout(tick, opts.intervalMs)
      })
  }

  timer = setTimeout(tick, opts.intervalMs)
  console.log('[worker] WAL drain started')

  return async () => {
    stopped = true
    if (timer) clearTimeout(timer)
    await running
    await opts.lease.release()
  }
}
