/**
 * Loads the database with the test users and trees defined in
 * `test-users.json` at the repo root.
 *
 * Idempotent: re-running resets each seeded tree back to the fixture, so it
 * doubles as "undo whatever I did while poking at the test data". Rows that
 * aren't part of the fixture are never touched.
 *
 * A test user with an email gets it as a confirmed email sign-in, password
 * included, reset to the fixture on every run.
 *
 * Usage: npm run seed   (from server/)
 */

import { prisma } from '../src/prisma.js'
import { hashPassword } from '../src/lib/password.js'
import { loadTestFixtures, type TestUser } from '../src/lib/testUsers.js'

/**
 * The email sign-in columns for a test user, or none when the fixture gives it
 * no email (a phone-only test user keeps whatever email it was given in the
 * app). Confirmed, so the purge never takes a test user and nothing waits on a
 * confirmation link. Any wrong-password pause goes with the reset, as does an
 * email a person typed over the fixture one through the app.
 */
async function emailSignIn(fixture: TestUser) {
  if (fixture.email === undefined || fixture.password === undefined) return {}

  // Upserting by phone would hit the unique index here as a bare P2002. Say
  // whose address it is instead, and leave that account alone.
  const holder = await prisma.user.findUnique({ where: { email: fixture.email } })
  if (holder && holder.phone !== fixture.phone) {
    throw new Error(
      `Test user "${fixture.key}" wants ${fixture.email}, but account ${holder.id} already has it. ` +
        'Change the email in test-users.json.',
    )
  }

  return {
    email: fixture.email,
    passwordHash: await hashPassword(fixture.password),
    emailConfirmedAt: holder?.emailConfirmedAt ?? new Date(),
    confirmBy: null,
    reminderSentAt: null,
    failedPasswordAttempts: 0,
    passwordPausedUntil: null,
  }
}

async function seed() {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('Refusing to seed test data with NODE_ENV=production')
  }

  const fixtures = loadTestFixtures()

  const userIdByKey = new Map<string, string>()
  for (const fixture of fixtures.users) {
    const signIn = await emailSignIn(fixture)
    const user = await prisma.user.upsert({
      where: { phone: fixture.phone },
      update: { name: fixture.name, ...signIn },
      create: { phone: fixture.phone, name: fixture.name, ...signIn },
    })
    userIdByKey.set(fixture.key, user.id)
    console.log(`user  ${fixture.key.padEnd(14)} ${fixture.phone}  ${fixture.email ?? '(no email)'}  ${user.id}`)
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

  console.log(
    '\nSeed complete. Log in from the DEV-only buttons on the login screen, or with a test ' +
      'user\'s email and password from test-users.json (needs AUTH_METHODS to include "email").',
  )
}

seed()
  .catch((err) => {
    console.error(err)
    process.exitCode = 1
  })
  .finally(() => prisma.$disconnect())
