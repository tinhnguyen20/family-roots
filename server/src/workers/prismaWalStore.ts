import { Prisma } from '../generated/prisma/client.js'
import { prisma } from '../prisma.js'
import { applyToDb, parseStoredEvent } from '../services/treeEvent.js'
import type { StoredWalEvent, WalStore } from './walDrain.js'

/** The production adapter at the WAL drain's store seam. Tests supply their own. */
export const prismaWalStore: WalStore = {
  async pendingTrees(limit) {
    // Grouped rather than "oldest N events, deduped": one tree with thousands of
    // pending events would otherwise fill that window and starve every other.
    const groups = await prisma.eventLog.groupBy({
      by: ['treeId'],
      where: { status: 'PENDING' },
      _min: { createdAt: true },
      orderBy: { _min: { createdAt: 'asc' } },
      take: limit,
    })
    return groups.map((g) => g.treeId)
  },

  async pendingFor(treeId, limit) {
    const events = await prisma.eventLog.findMany({
      where: { treeId, status: 'PENDING' },
      orderBy: { createdAt: 'asc' },
      take: limit,
      select: { id: true, treeId: true, payload: true },
    })
    return events as StoredWalEvent[]
  },

  async apply(event) {
    const parsed = parseStoredEvent(event.payload)
    await prisma.$transaction(async (tx) => {
      const deleted = await applyToDb(tx, event.treeId, parsed)
      await tx.eventLog.update({
        where: { id: event.id },
        data: {
          status: 'PROCESSED',
          processedAt: new Date(),
          // What a delete removed, so it can be restored once the history behind it is pruned.
          snapshot: deleted ? (deleted as unknown as Prisma.InputJsonValue) : Prisma.DbNull,
        },
      })
    })
  },

  async markFailed(eventId, reason) {
    await prisma.eventLog.update({
      where: { id: eventId },
      data: { status: 'FAILED', failReason: reason },
    })
  },

  async touchTree(treeId) {
    // updateMany, so a tree deleted while its events were draining is a no-op
    // rather than a throw that would fail the batch it no longer belongs to.
    await prisma.familyTree.updateMany({ where: { id: treeId }, data: { updatedAt: new Date() } })
  },
}
