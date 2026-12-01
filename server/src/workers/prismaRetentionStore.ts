import { Prisma } from '../generated/prisma/client.js'
import { prisma } from '../prisma.js'
import type { RetentionStore } from './retention.js'

/**
 * The production adapter at retention's store seam, and the only code that touches
 * the tables for it. The core's tests supply their own store.
 *
 * `treeIds` narrows every statement to those trees. The worker never passes it: it is
 * how the integration test runs this SQL against a shared database without reaching
 * anybody else's trees.
 */

const inTrees = (column: Prisma.Sql, treeIds?: readonly string[]) =>
  treeIds ? Prisma.sql`AND ${column} = ANY(${[...treeIds]}::text[])` : Prisma.empty

/** Processed history from before the cutoff: what pruneEvents deletes. */
const prunableEvents = (cutoff: Date, treeIds?: readonly string[]) => Prisma.sql`
  SELECT id FROM "EventLog"
  WHERE status = 'PROCESSED' AND "createdAt" < ${cutoff} ${inTrees(Prisma.sql`"treeId"`, treeIds)}`

/**
 * Photos from before the cutoff that nothing will name once the history before the
 * cutoff is gone: no person in the tree shows it, and no event that survives the prune
 * (pending, failed, or inside the window, its delete snapshot included) names it.
 *
 * A photo is named by its address, `/trees/<treeId>/photos/<photoId>` (see
 * src/family-tree/photoAddress.ts), wherever that appears: a person's photoUrl, an
 * update's patch, a delete's snapshot. The names are collected in one pass over the
 * people and the retained events and anti-joined, rather than searched for photo by
 * photo, which cost photos × events (18.7 s for 2,000 photos against 20,000 events).
 */
const ADDRESS = '/trees/([A-Za-z0-9_-]+)/photos/([A-Za-z0-9_-]+)'
const prunablePhotos = (cutoff: Date, treeIds?: readonly string[]) => Prisma.sql`
  WITH named AS (
    SELECT m[1] AS "treeId", m[2] AS id
    FROM "Person" pe, regexp_matches(pe."photoUrl", ${ADDRESS}, 'g') AS m
    WHERE true ${inTrees(Prisma.sql`pe."treeId"`, treeIds)}
    UNION
    SELECT m[1], m[2]
    FROM "EventLog" e,
      regexp_matches(e.payload::text || ' ' || coalesce(e.snapshot::text, ''), ${ADDRESS}, 'g') AS m
    WHERE NOT (e.status = 'PROCESSED' AND e."createdAt" < ${cutoff})
      ${inTrees(Prisma.sql`e."treeId"`, treeIds)}
  )
  SELECT p.id FROM "Photo" p
  WHERE p."createdAt" < ${cutoff} ${inTrees(Prisma.sql`p."treeId"`, treeIds)}
    AND NOT EXISTS (SELECT 1 FROM named n WHERE n.id = p.id AND n."treeId" = p."treeId")`

async function countOf(query: Prisma.Sql): Promise<number> {
  const [row] = await prisma.$queryRaw<{ n: bigint }[]>`SELECT count(*) AS n FROM (${query}) AS q`
  return Number(row?.n ?? 0)
}

export function createPrismaRetentionStore(treeIds?: readonly string[]): RetentionStore {
  return {
    async pruneEvents(cutoff, batch) {
      let total = 0
      for (;;) {
        // In batches: one statement over a long history would hold its locks the whole time.
        const deleted = await prisma.$executeRaw`
          DELETE FROM "EventLog" WHERE id IN (${prunableEvents(cutoff, treeIds)} LIMIT ${batch})`
        total += deleted
        if (deleted < batch) return total
      }
    },

    async prunePhotos(cutoff) {
      // PhotoBytes goes with its Photo by cascade.
      return prisma.$executeRaw`DELETE FROM "Photo" WHERE id IN (${prunablePhotos(cutoff, treeIds)})`
    },

    countEvents: (cutoff) => countOf(prunableEvents(cutoff, treeIds)),
    countPhotos: (cutoff) => countOf(prunablePhotos(cutoff, treeIds)),
  }
}

export const prismaRetentionStore: RetentionStore = createPrismaRetentionStore()
