/**
 * Owns the lifetime of the rooms an instance is holding.
 *
 * The invariant, which used to be a convention spread across every caller:
 * **exactly one room per treeId per instance.** A bare Map could not promise
 * that. `rooms.get(treeId)` followed by an awaited load followed by
 * `rooms.set(treeId, room)` has a hole in the middle, and two sockets reaching a
 * cold tree in the same tick both fell through it: both loaded, the second
 * `set` won, and the first room kept serving its clients from a doc nothing
 * published into. Worse, when that orphan's last client left it called
 * `unsubscribeRoom(treeId)` and took the *surviving* room's relay subscription
 * with it — that tree went deaf to every other instance until it was reloaded.
 *
 * So the load is memoised while it is in flight, and eviction checks room
 * identity rather than just the key.
 *
 * Deliberately knows nothing about Yjs, Prisma or Redis: `load` and `unload` are
 * injected, which is also what lets the registry's own tests drive it with a
 * counting fake instead of a database.
 */

export interface RoomRegistry<R> {
  /**
   * Get-or-load, and hold it. Concurrent callers for one treeId share a single
   * load and get the same room back.
   */
  acquire(treeId: string): Promise<R>
  /**
   * Give up one hold. When the last one goes, the room becomes eligible for
   * eviction after the idle window — not immediately, so a reconnect keeps it.
   */
  release(treeId: string): void
  /**
   * The tree this room stood for is gone, so the room goes now: holders or not,
   * and through `discard` rather than `unload`, because unloading persists and
   * there is nothing left to persist into. A release from a socket that was in
   * it finds nothing, and the next acquire goes back through `load`, which is
   * what gets to refuse it.
   */
  discard(treeId: string): void
  /** Never loads. For callers that only care about an already-resident room. */
  peek(treeId: string): R | undefined
  /** Resident rooms and total holds, for reporting capacity. */
  stats(): { resident: number; held: number }
}

export interface RoomRegistryOptions<R> {
  load: (treeId: string) => Promise<R>
  unload: (treeId: string, room: R) => void
  /** Ends a room whose tree no longer exists. Must not persist anything. */
  discard: (treeId: string, room: R) => void
  /** How long a room with no holders stays resident, in case of a reconnect. */
  evictAfterMs: number
  /** Soft ceiling on resident rooms. Held rooms are never evicted to meet it. */
  maxResident: number
}

interface Entry<R> {
  room: R
  held: number
  evictTimer: ReturnType<typeof setTimeout> | null
  /** When `held` last reached zero. Only meaningful while evictTimer is set. */
  idleSince: number
}

export function createRoomRegistry<R>(opts: RoomRegistryOptions<R>): RoomRegistry<R> {
  const { load, unload, discard, evictAfterMs, maxResident } = opts

  const rooms = new Map<string, Entry<R>>()
  const loading = new Map<string, Promise<R>>()

  function cancelEviction(entry: Entry<R>) {
    if (entry.evictTimer) {
      clearTimeout(entry.evictTimer)
      entry.evictTimer = null
    }
  }

  function evict(treeId: string, entry: Entry<R>) {
    // Identity, not just the key: a timer armed for one room must never drop
    // whatever happens to be under that key when it fires. With the load
    // memoised below a replacement can no longer happen, and this is what makes
    // that a property of the code rather than something you have to reason out.
    if (rooms.get(treeId) !== entry) return
    if (entry.held > 0) return
    cancelEviction(entry)
    rooms.delete(treeId)
    unload(treeId, entry.room)
  }

  /**
   * Brings resident rooms back under the ceiling by evicting idle ones early,
   * longest-idle first. A room that is still held, or one that was just loaded
   * and whose acquirer has not taken its hold yet (no evict timer), is not a
   * candidate.
   */
  function sweep() {
    if (rooms.size <= maxResident) return
    const idle = [...rooms]
      .filter(([, entry]) => entry.held === 0 && entry.evictTimer !== null)
      .sort((a, b) => a[1].idleSince - b[1].idleSince)
    for (const [treeId, entry] of idle) {
      if (rooms.size <= maxResident) return
      evict(treeId, entry)
    }
  }

  async function acquire(treeId: string): Promise<R> {
    const resident = rooms.get(treeId)
    if (resident) {
      resident.held += 1
      cancelEviction(resident)
      return resident.room
    }

    let pending = loading.get(treeId)
    if (!pending) {
      // The entry is created inside the load's own continuation, so it is in
      // `rooms` before this promise resolves for anybody waiting on it.
      pending = (async () => {
        try {
          const room = await load(treeId)
          rooms.set(treeId, { room, held: 0, evictTimer: null, idleSince: 0 })
          return room
        } finally {
          // Cleared on rejection too: a failed load must not poison the key.
          loading.delete(treeId)
        }
      })()
      // Safe after the call: the body above runs synchronously as far as its
      // first await, so the delete in that finally cannot beat this set.
      loading.set(treeId, pending)
    }

    await pending

    const entry = rooms.get(treeId)!
    entry.held += 1
    cancelEviction(entry)
    sweep()
    return entry.room
  }

  function release(treeId: string): void {
    const entry = rooms.get(treeId)
    if (!entry || entry.held === 0) return
    entry.held -= 1
    if (entry.held > 0) return

    entry.idleSince = Date.now()
    entry.evictTimer = setTimeout(() => {
      entry.evictTimer = null
      evict(treeId, entry)
    }, evictAfterMs)
  }

  return {
    acquire,
    release,
    discard: (treeId) => {
      const entry = rooms.get(treeId)
      if (!entry) return
      cancelEviction(entry)
      rooms.delete(treeId)
      discard(treeId, entry.room)
    },
    peek: (treeId) => rooms.get(treeId)?.room,
    stats: () => {
      let held = 0
      for (const entry of rooms.values()) held += entry.held
      return { resident: rooms.size, held }
    },
  }
}
