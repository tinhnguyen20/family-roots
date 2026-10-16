import type { StoredWalEvent, WalStore } from '../../src/workers/walDrain.js'

interface Row {
  id: string
  treeId: string
  payload: unknown
  createdAt: number
  status: 'PENDING' | 'PROCESSED' | 'FAILED'
  failReason?: string
}

export interface MemoryWal extends WalStore {
  /** Queue an event. createdAt is the insertion order unless one is given. */
  add(treeId: string, payload: unknown, createdAt?: number): string
  /** Every apply() that succeeded, in the order it happened. */
  readonly applied: string[]
  readonly failed: Array<{ id: string; reason: string }>
  readonly touched: string[]
  row(id: string): Row | undefined
  /** Make apply() throw for one event, once. */
  failOn(id: string, message: string): void
}

/**
 * The in-memory adapter at the drain's store seam — the second adapter that
 * makes it a real one. No Postgres, no Redis, no dev stack.
 */
export function createMemoryWal(): MemoryWal {
  const rows = new Map<string, Row>()
  const applied: string[] = []
  const failed: Array<{ id: string; reason: string }> = []
  const touched: string[] = []
  const throwOn = new Map<string, string>()
  let seq = 0

  const pending = () => [...rows.values()].filter((r) => r.status === 'PENDING')

  return {
    applied,
    failed,
    touched,

    add(treeId, payload, createdAt) {
      const id = `e${++seq}`
      rows.set(id, { id, treeId, payload, createdAt: createdAt ?? seq, status: 'PENDING' })
      return id
    },

    row: (id) => rows.get(id),

    failOn(id, message) {
      throwOn.set(id, message)
    },

    async pendingTrees(limit) {
      const oldest = new Map<string, number>()
      for (const row of pending()) {
        const seen = oldest.get(row.treeId)
        if (seen === undefined || row.createdAt < seen) oldest.set(row.treeId, row.createdAt)
      }
      return [...oldest.entries()]
        .sort((a, b) => a[1] - b[1])
        .slice(0, limit)
        .map(([treeId]) => treeId)
    },

    async pendingFor(treeId, limit) {
      return pending()
        .filter((r) => r.treeId === treeId)
        .sort((a, b) => a.createdAt - b.createdAt)
        .slice(0, limit)
        .map(({ id, treeId: t, payload }): StoredWalEvent => ({ id, treeId: t, payload }))
    },

    async apply(event) {
      const message = throwOn.get(event.id)
      if (message !== undefined) {
        throwOn.delete(event.id)
        throw new Error(message)
      }
      const row = rows.get(event.id)
      // Claiming is what the lease is for; if two drains both reach one event
      // this is where it shows up, so record the application either way.
      if (row) row.status = 'PROCESSED'
      applied.push(event.id)
    },

    async markFailed(eventId, reason) {
      const row = rows.get(eventId)
      if (row) {
        row.status = 'FAILED'
        row.failReason = reason
      }
      failed.push({ id: eventId, reason })
    },

    async touchTree(treeId) {
      touched.push(treeId)
    },
  }
}
