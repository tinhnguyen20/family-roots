import type { EventKind } from '../generated/prisma/client.js'
import { prisma } from '../prisma.js'
import { applyTreeEvent } from '../ws/yjsRooms.js'
import type { TreeEvent } from './treeEvent.js'

/**
 * The one write path for a Tree mutation: durable first (the EventLog WAL),
 * then visible (the live Y.Doc, which broadcasts to connected clients).
 * The background materializer drains the WAL into Postgres.
 */
export async function emitTreeEvent(treeId: string, actorId: string, event: TreeEvent): Promise<void> {
  await prisma.eventLog.create({
    data: {
      treeId,
      actorId,
      kind: event.kind as EventKind,
      payload: event as object,
    },
  })
  applyTreeEvent(treeId, event)
}
