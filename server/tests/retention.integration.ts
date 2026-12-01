/**
 * Retention against a real Postgres
 *
 * The unit tests pin retention's decisions over an in-memory store. This runs the SQL
 * those decisions stand on, and the drain's delete snapshot it relies on.
 *
 * Verifies:
 *   1. Draining a PERSON_DELETE keeps the person and the edges at both ends on the
 *      event's snapshot; draining an EDGE_DELETE keeps the edge
 *   2. The dry-run counts match what the prune then deletes
 *   3. Processed events from before the cutoff go; recent ones and old FAILED ones stay
 *   4. A photo goes only when it is old and nothing left names it: not a fresh upload,
 *      not one a person shows, not one a retained delete snapshot or failed event names
 *   5. The store's tree filter holds: a tree outside it is not touched
 *
 * Prerequisites:
 *   - Postgres reachable at DATABASE_URL in server/.env, migrated
 *     (npx prisma migrate deploy)
 *
 * Safety: the database behind this is real, and may be the dev database with the
 * family trees the user cares about. Everything here is on two trees this script made,
 * for a user it made. Every store call passes those trees as its filter, so the prune
 * cannot reach any other tree, and cleanup is scoped to exactly what it made and runs
 * before the results are judged, so a failing run still tidies up.
 *
 * Rows that must outlive the script's own steps are FAILED, never PENDING: a dev API on
 * the same database drains PENDING rows within 100 ms and would race the script.
 *
 * Usage: npm run test:retention
 */

import 'dotenv/config'
import { nanoid } from 'nanoid'
import { prisma } from '../src/prisma.js'
import { prismaWalStore } from '../src/workers/prismaWalStore.js'
import { createPrismaRetentionStore } from '../src/workers/prismaRetentionStore.js'
import { retentionCutoff } from '../src/workers/retention.js'
import type { DeletedRows } from '../src/services/treeEvent.js'

const green = (s: string) => `\x1b[32m${s}\x1b[0m`
const red = (s: string) => `\x1b[31m${s}\x1b[0m`
const bold = (s: string) => `\x1b[1m${s}\x1b[0m`

let passed = 0
let failed = 0
function expect(label: string, actual: unknown, wanted: unknown) {
  if (JSON.stringify(actual) === JSON.stringify(wanted)) {
    passed++
    console.log(`  ${green('✓')} ${label}`)
  } else {
    failed++
    console.log(`  ${red('✗')} ${label}  got ${JSON.stringify(actual)}, wanted ${JSON.stringify(wanted)}`)
  }
}

const DAY = 24 * 60 * 60 * 1000
const NOW = new Date()
const daysAgo = (days: number) => new Date(NOW.getTime() - days * DAY)
const RETENTION_DAYS = 30
const OLD = daysAgo(40)
const run = nanoid(8)

async function makePhoto(treeId: string, uploaderId: string, label: string, createdAt: Date) {
  const photo = await prisma.photo.create({
    data: {
      id: `rt${run}${label}`.replace(/[^A-Za-z0-9]/g, ''),
      treeId,
      uploaderId,
      byteSize: 4,
      width: 1,
      height: 1,
      createdAt,
      bytes: { create: { bytes: Buffer.from([0xff, 0xd8, 0xff, 0xd9]) } },
    },
  })
  return photo.id
}

const address = (treeId: string, photoId: string) => `/trees/${treeId}/photos/${photoId}`

/** Written FAILED so a running drain leaves it alone; apply() marks it PROCESSED. */
async function drainDelete(treeId: string, actorId: string, payload: object): Promise<DeletedRows | null> {
  const row = await prisma.eventLog.create({
    data: { treeId, actorId, kind: (payload as { kind: string }).kind as never, payload, status: 'FAILED' },
  })
  await prismaWalStore.apply({ id: row.id, treeId, payload })
  const after = await prisma.eventLog.findUniqueOrThrow({ where: { id: row.id } })
  return after.snapshot as DeletedRows | null
}

async function main() {
  console.log(bold('\nretention.integration\n'))

  const user = await prisma.user.create({
    data: { email: `retention-${run}@example.test`, passwordHash: 'not-a-hash', name: 'Retention test' },
  })
  const tree = await prisma.familyTree.create({ data: { name: `retention ${run}`, ownerId: user.id } })
  const other = await prisma.familyTree.create({ data: { name: `retention other ${run}`, ownerId: user.id } })

  try {
    // ── Setup ────────────────────────────────────────────────────
    const phA = await makePhoto(tree.id, user.id, 'a', OLD) // A's photo; A is deleted below
    const phLive = await makePhoto(tree.id, user.id, 'live', OLD) // shown by B
    const phOld = await makePhoto(tree.id, user.id, 'old', OLD) // named only by old history
    const phFailed = await makePhoto(tree.id, user.id, 'failed', OLD) // named only by an old FAILED event
    const phYoung = await makePhoto(tree.id, user.id, 'young', NOW) // uploaded, not attached yet
    const phOther = await makePhoto(other.id, user.id, 'other', OLD) // outside the filter

    const person = (id: string, photoUrl = '') =>
      prisma.person.create({ data: { id: `rt${run}${id}`, treeId: tree.id, name: id, photoUrl } })
    const a = await person('A', address(tree.id, phA))
    const b = await person('B', address(tree.id, phLive))
    const c = await person('C')
    const edge = (id: string, fromId: string, toId: string, kind: 'UNION' | 'PARENT') =>
      prisma.relationEdge.create({ data: { id: `rt${run}${id}`, treeId: tree.id, fromId, toId, kind } })
    const e1 = await edge('e1', a.id, b.id, 'UNION')
    const e2 = await edge('e2', c.id, a.id, 'PARENT')
    const e3 = await edge('e3', b.id, c.id, 'PARENT')

    const history = (treeId: string, status: 'PROCESSED' | 'FAILED', createdAt: Date, payload: object) =>
      prisma.eventLog.create({
        data: { treeId, actorId: user.id, kind: 'PERSON_UPDATE', payload, status, createdAt },
      })
    const oldDone = await history(tree.id, 'PROCESSED', OLD, { kind: 'PERSON_UPDATE', personId: c.id, patch: { photoUrl: address(tree.id, phOld) } })
    const oldFailed = await history(tree.id, 'FAILED', OLD, { kind: 'PERSON_UPDATE', personId: c.id, patch: { photoUrl: address(tree.id, phFailed) } })
    const otherOldDone = await history(other.id, 'PROCESSED', OLD, { kind: 'PERSON_UPDATE', personId: 'x', patch: { name: 'x' } })

    // ── 1. Delete snapshots ──────────────────────────────────────
    const edgeSnap = await drainDelete(tree.id, user.id, { kind: 'EDGE_DELETE', edgeId: e3.id })
    const personSnap = await drainDelete(tree.id, user.id, { kind: 'PERSON_DELETE', personId: a.id })
    const missingSnap = await drainDelete(tree.id, user.id, { kind: 'PERSON_DELETE', personId: 'nobody' })
    const aLeft = await prisma.person.count({ where: { id: a.id } })
    const aEdgesLeft = await prisma.relationEdge.count({ where: { id: { in: [e1.id, e2.id, e3.id] } } })

    // ── 2–5. Count, then prune, scoped to `tree` only ────────────
    const store = createPrismaRetentionStore([tree.id])
    const cutoff = retentionCutoff(NOW, RETENTION_DAYS)
    const counted = { events: await store.countEvents(cutoff), photos: await store.countPhotos(cutoff) }
    const pruned = { events: await store.pruneEvents(cutoff, 1), photos: await store.prunePhotos(cutoff) }

    const eventsLeft = await prisma.eventLog.findMany({ where: { id: { in: [oldDone.id, oldFailed.id, otherOldDone.id] } }, select: { id: true } })
    const recentDeletes = await prisma.eventLog.count({ where: { treeId: tree.id, kind: { in: ['PERSON_DELETE', 'EDGE_DELETE'] } } })
    const photosLeft = await prisma.photo.findMany({ where: { treeId: { in: [tree.id, other.id] } }, select: { id: true }, orderBy: { id: 'asc' } })
    const bytesOfOld = await prisma.photoBytes.count({ where: { photoId: phOld } })

    // ── Clean up before judging ──────────────────────────────────
    await cleanup(user.id, [tree.id, other.id])

    console.log(bold('1. Delete snapshots'))
    expect('the person delete keeps the person row', personSnap?.person?.id, a.id)
    expect('…with their photo address', personSnap?.person?.photoUrl, address(tree.id, phA))
    expect('…and the edges at both ends that went with them', personSnap?.edges.map((e) => e.id), [e1.id, e2.id].sort())
    expect('the edge delete keeps the edge', edgeSnap?.edges.map((e) => [e.id, e.fromId, e.toId]), [[e3.id, b.id, c.id]])
    expect('a delete that found nothing keeps no snapshot', missingSnap, null)
    expect('the person and their edges are gone from the tables', [aLeft, aEdgesLeft], [0, 0])

    console.log(bold('2. Dry-run counts match the prune'))
    expect('counted one old processed event and one photo', counted, { events: 1, photos: 1 })
    expect('pruned the same, in batches of one', pruned, { events: 1, photos: 1 })

    console.log(bold('3. Events'))
    expect('the old processed event is gone, the old failed one stays', eventsLeft.map((e) => e.id).sort(), [oldFailed.id, otherOldDone.id].sort())
    expect('the recent deletes, snapshots and all, stay', recentDeletes, 3)

    console.log(bold('4–5. Photos'))
    expect('only the old photo nothing names is gone, bytes and all', photosLeft.map((p) => p.id), [phA, phFailed, phLive, phOther, phYoung].sort())
    expect('its bytes went with it', bytesOfOld, 0)
  } catch (err) {
    await cleanup(user.id, [tree.id, other.id])
    throw err
  }
}

let cleaned = false
/** Only what this script made: its two trees (events, photos and people cascade) and its user. */
async function cleanup(userId: string, treeIds: string[]) {
  if (cleaned) return
  cleaned = true
  await prisma.familyTree.deleteMany({ where: { id: { in: treeIds }, ownerId: userId } })
  await prisma.user.deleteMany({ where: { id: userId, email: { endsWith: '@example.test' } } })
}

main()
  .then(() => {
    console.log(`\n${passed} passed, ${failed} failed\n`)
    process.exitCode = failed > 0 ? 1 : 0
  })
  .catch((err) => {
    console.error(red(String(err?.stack ?? err)))
    process.exitCode = 1
  })
  .finally(() => prisma.$disconnect())
