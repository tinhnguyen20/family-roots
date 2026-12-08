/**
 * Loads the Kardashian–Jenner example tree, which every account can view.
 *
 * Safe to run anywhere, production included, and to re-run: it touches only the tree
 * with EXAMPLE_TREE_ID and its owner account, and refuses if that id is already a
 * tree that is not an example. It never reads or changes anyone's own trees.
 *
 * Accounts join the tree as VIEWERs the next time they list their trees. A server
 * already holding the tree's live room keeps the old copy until it restarts.
 *
 * Usage: npm run seed:example   (from server/)
 */
import { prisma } from '../src/prisma.js'
import {
  EXAMPLE_OWNER_NAME,
  EXAMPLE_OWNER_PHONE,
  EXAMPLE_TREE,
  EXAMPLE_TREE_ID,
  EXAMPLE_TREE_NAME,
} from './exampleTree.js'

async function seedExample() {
  const existing = await prisma.familyTree.findUnique({ where: { id: EXAMPLE_TREE_ID } })
  if (existing && !existing.isExample) {
    throw new Error(`Tree ${EXAMPLE_TREE_ID} exists and is not an example tree; leaving it alone.`)
  }

  const owner = await prisma.user.upsert({
    where: { phone: EXAMPLE_OWNER_PHONE },
    update: { name: EXAMPLE_OWNER_NAME },
    create: { phone: EXAMPLE_OWNER_PHONE, name: EXAMPLE_OWNER_NAME },
  })

  await prisma.$transaction(async (tx) => {
    await tx.familyTree.upsert({
      where: { id: EXAMPLE_TREE_ID },
      update: { name: EXAMPLE_TREE_NAME, ownerId: owner.id, isExample: true },
      create: { id: EXAMPLE_TREE_ID, name: EXAMPLE_TREE_NAME, ownerId: owner.id, isExample: true },
    })
    // Reset to the fixture. The WAL and the persisted Yjs state are projections of
    // the rows, so drop them or a room would hydrate from the stale copy.
    await tx.relationEdge.deleteMany({ where: { treeId: EXAMPLE_TREE_ID } })
    await tx.person.deleteMany({ where: { treeId: EXAMPLE_TREE_ID } })
    await tx.eventLog.deleteMany({ where: { treeId: EXAMPLE_TREE_ID } })
    await tx.yjsDoc.deleteMany({ where: { treeId: EXAMPLE_TREE_ID } })
    await tx.person.createMany({ data: EXAMPLE_TREE.persons.map((p) => ({ ...p, treeId: EXAMPLE_TREE_ID })) })
    await tx.relationEdge.createMany({ data: EXAMPLE_TREE.edges.map((e) => ({ ...e, treeId: EXAMPLE_TREE_ID })) })
    await tx.treeMember.upsert({
      where: { treeId_userId: { treeId: EXAMPLE_TREE_ID, userId: owner.id } },
      update: { role: 'ADMIN' },
      create: { treeId: EXAMPLE_TREE_ID, userId: owner.id, role: 'ADMIN' },
    })
  })

  console.log(`example tree ${EXAMPLE_TREE_ID}: ${EXAMPLE_TREE.persons.length} persons, ${EXAMPLE_TREE.edges.length} edges`)
}

seedExample()
  .catch((err) => {
    console.error(err)
    process.exitCode = 1
  })
  .finally(() => prisma.$disconnect())
