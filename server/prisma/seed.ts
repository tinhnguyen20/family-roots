/**
 * Loads the database with the test users and trees defined in
 * `test-users.json` at the repo root.
 *
 * Idempotent: re-running resets each seeded tree back to the fixture, so it
 * doubles as "undo whatever I did while poking at the test data". Rows that
 * aren't part of the fixture are never touched.
 *
 * Usage: npm run seed   (from server/)
 */

import { PrismaClient } from '@prisma/client'
import { loadTestFixtures } from '../src/lib/testUsers.js'

const prisma = new PrismaClient()

async function seed() {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('Refusing to seed test data with NODE_ENV=production')
  }

  const fixtures = loadTestFixtures()

  const userIdByKey = new Map<string, string>()
  for (const fixture of fixtures.users) {
    const user = await prisma.user.upsert({
      where: { phone: fixture.phone },
      update: { name: fixture.name },
      create: { phone: fixture.phone, name: fixture.name },
    })
    userIdByKey.set(fixture.key, user.id)
    console.log(`user  ${fixture.key.padEnd(14)} ${fixture.phone}  ${user.id}`)
  }

  for (const tree of fixtures.trees) {
    const ownerId = userIdByKey.get(tree.ownerKey)!

    await prisma.familyTree.upsert({
      where: { id: tree.id },
      update: { name: tree.name, ownerId },
      create: { id: tree.id, name: tree.name, ownerId },
    })

    // Wipe the tree back to the fixture. Edges go with their persons via the
    // cascade, but delete them first so an edge whose endpoints survive a
    // fixture edit doesn't linger.
    await prisma.relationEdge.deleteMany({ where: { treeId: tree.id } })
    await prisma.person.deleteMany({ where: { treeId: tree.id } })

    // The WAL and the persisted Yjs state are projections of the tree. Leaving
    // them in place would let a room hydrate from stale state and undo the
    // seed, so drop both and let the room rebuild from these rows.
    await prisma.eventLog.deleteMany({ where: { treeId: tree.id } })
    await prisma.yjsDoc.deleteMany({ where: { treeId: tree.id } })

    if (tree.persons.length) {
      await prisma.person.createMany({
        data: tree.persons.map((p) => ({ ...p, treeId: tree.id })),
      })
    }
    if (tree.edges.length) {
      await prisma.relationEdge.createMany({
        data: tree.edges.map((e) => ({ ...e, treeId: tree.id })),
      })
    }

    for (const member of tree.members) {
      const userId = userIdByKey.get(member.userKey)!
      await prisma.treeMember.upsert({
        where: { treeId_userId: { treeId: tree.id, userId } },
        update: { role: member.role },
        create: { treeId: tree.id, userId, role: member.role },
      })
    }

    console.log(
      `tree  ${tree.name}  ${tree.id}  ` +
        `(${tree.persons.length} persons, ${tree.edges.length} edges, ${tree.members.length} members)`,
    )
  }

  console.log('\nSeed complete. Log in from the DEV-only buttons on the login screen.')
}

seed()
  .catch((err) => {
    console.error(err)
    process.exitCode = 1
  })
  .finally(() => prisma.$disconnect())
