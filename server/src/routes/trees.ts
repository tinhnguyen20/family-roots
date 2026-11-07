import { Router } from 'express'
import { nanoid } from 'nanoid'
import { prisma } from '../prisma.js'
import { requireAuth } from '../middleware/auth.js'
import { requireTreeRole } from '../lib/roles.js'
import { membersAsSeenBy } from '../lib/memberView.js'
import { HttpError } from '../middleware/errorHandler.js'
import {
  createEdgeSchema,
  createInviteSchema,
  createPersonSchema,
  createTreeSchema,
  positionsSchema,
  updateEdgeSchema,
  updateMemberSchema,
  updatePersonSchema,
  updateTreeSchema,
} from '../lib/validation.js'
import { emitTreeEvent } from '../services/emitTreeEvent.js'
import { closeDeletedTree, roomHasPerson } from '../ws/yjsRooms.js'
import type { RelationEdge } from '../ws/types.js'

export const treesRouter = Router()
treesRouter.use(requireAuth)

const ROLE_RANK = { VIEWER: 0, COMMENTER: 1, EDITOR: 2, ADMIN: 3 } as const

function serializeTree(tree: Awaited<ReturnType<typeof loadFullTree>>, viewerId: string) {
  return {
    id: tree.id,
    name: tree.name,
    createdAt: tree.createdAt,
    updatedAt: tree.updatedAt,
    persons: tree.persons,
    edges: tree.edges.map((e) => ({
      id: e.id,
      fromId: e.fromId,
      toId: e.toId,
      kind: e.kind,
      unionKind: e.unionKind,
      since: e.since,
      until: e.until,
    })),
    members: membersAsSeenBy(tree.members, viewerId),
  }
}

function loadFullTree(treeId: string) {
  return prisma.familyTree.findUniqueOrThrow({
    where: { id: treeId },
    include: { persons: true, edges: true, members: { include: { user: { select: { name: true, phone: true } } } } },
  })
}

// A person created moments ago is in the live doc and the WAL but not yet
// materialized into Postgres, so ask the room before falling back to the table.
async function personBelongsToTree(treeId: string, personId: string): Promise<boolean> {
  if (roomHasPerson(treeId, personId)) return true
  return (await prisma.person.count({ where: { id: personId, treeId } })) > 0
}

treesRouter.get('/', async (req, res) => {
  const memberships = await prisma.treeMember.findMany({
    where: { userId: req.user!.sub },
    include: { tree: true },
    orderBy: { tree: { updatedAt: 'desc' } },
  })
  res.json({
    trees: memberships.map((m) => ({ id: m.tree.id, name: m.tree.name, role: m.role, updatedAt: m.tree.updatedAt })),
  })
})

treesRouter.post('/', async (req, res) => {
  const { name } = createTreeSchema.parse(req.body)
  const tree = await prisma.$transaction(async (tx) => {
    const created = await tx.familyTree.create({
      data: {
        name,
        ownerId: req.user!.sub,
        members: { create: { userId: req.user!.sub, role: 'ADMIN' } },
      },
    })
    await tx.person.create({
      data: { name: 'Your Name', birth: '', death: '', notes: '', photoUrl: '', sex: '', x: 100, y: 100, treeId: created.id },
    })
    return created
  })
  res.status(201).json({ id: tree.id, name: tree.name, role: 'ADMIN' as const, updatedAt: tree.updatedAt })
})

treesRouter.get('/:id', async (req, res) => {
  const membership = await requireTreeRole(req.params.id, req.user!.sub, 'VIEWER')
  const tree = await loadFullTree(req.params.id)
  res.json({ ...serializeTree(tree, req.user!.sub), myRole: membership.role })
})

treesRouter.patch('/:id', async (req, res) => {
  await requireTreeRole(req.params.id, req.user!.sub, 'EDITOR')
  const data = updateTreeSchema.parse(req.body)
  if (data.name) {
    await emitTreeEvent(req.params.id, req.user!.sub, { kind: 'TREE_RENAME', name: data.name })
  }
  res.status(202).json({ queued: true })
})

treesRouter.delete('/:id', async (req, res) => {
  await requireTreeRole(req.params.id, req.user!.sub, 'ADMIN')
  await prisma.familyTree.delete({ where: { id: req.params.id } })
  closeDeletedTree(req.params.id)
  res.status(204).end()
})

treesRouter.post('/:id/persons', async (req, res) => {
  await requireTreeRole(req.params.id, req.user!.sub, 'EDITOR')
  const data = createPersonSchema.parse(req.body ?? {})
  const person = { id: nanoid(), ...data }

  await emitTreeEvent(req.params.id, req.user!.sub, { kind: 'PERSON_CREATE', person })

  res.status(202).json({ ...person, treeId: req.params.id, createdAt: new Date(), updatedAt: new Date() })
})

// Registered before the :personId route below, or "positions" would be
// captured as a person id and never reach this handler.
treesRouter.patch('/:id/persons/positions', async (req, res) => {
  await requireTreeRole(req.params.id, req.user!.sub, 'EDITOR')
  const positions = positionsSchema.parse(req.body)

  await emitTreeEvent(req.params.id, req.user!.sub, { kind: 'PERSON_POSITIONS_UPDATE', positions })

  res.status(202).json({ queued: true })
})

treesRouter.patch('/:id/persons/:personId', async (req, res) => {
  await requireTreeRole(req.params.id, req.user!.sub, 'EDITOR')
  const patch = updatePersonSchema.parse(req.body)

  await emitTreeEvent(req.params.id, req.user!.sub, {
    kind: 'PERSON_UPDATE',
    personId: req.params.personId,
    patch,
  })

  res.status(202).json({ id: req.params.personId, ...patch })
})

treesRouter.delete('/:id/persons/:personId', async (req, res) => {
  await requireTreeRole(req.params.id, req.user!.sub, 'EDITOR')
  await emitTreeEvent(req.params.id, req.user!.sub, { kind: 'PERSON_DELETE', personId: req.params.personId })
  res.status(202).json({ queued: true })
})

treesRouter.post('/:id/edges', async (req, res) => {
  await requireTreeRole(req.params.id, req.user!.sub, 'EDITOR')
  const data = createEdgeSchema.parse(req.body)
  const [from, to] = await Promise.all([
    personBelongsToTree(req.params.id, data.fromId),
    personBelongsToTree(req.params.id, data.toId),
  ])
  if (!from || !to) throw new HttpError(400, 'Both persons must belong to this tree')

  const edge: RelationEdge =
    data.kind === 'UNION'
      ? {
          id: nanoid(),
          from: data.fromId,
          to: data.toId,
          kind: 'union',
          // A client from before unions sends no kind; everything else names one.
          unionKind: data.unionKind ?? 'marriage',
          ...(data.since ? { since: data.since } : {}),
          ...(data.until ? { until: data.until } : {}),
        }
      : { id: nanoid(), from: data.fromId, to: data.toId, kind: 'parent' }

  await emitTreeEvent(req.params.id, req.user!.sub, { kind: 'EDGE_CREATE', edge })

  res.status(202).json({
    id: edge.id,
    fromId: edge.from,
    toId: edge.to,
    kind: data.kind,
    unionKind: edge.unionKind,
    since: edge.since,
    until: edge.until,
  })
})

// Changing what a union is — married, previously married, its dates — without
// deleting and recreating it, which would lose the edge id every client holds.
treesRouter.patch('/:id/edges/:edgeId', async (req, res) => {
  await requireTreeRole(req.params.id, req.user!.sub, 'EDITOR')
  const patch = updateEdgeSchema.parse(req.body)

  await emitTreeEvent(req.params.id, req.user!.sub, {
    kind: 'EDGE_UPDATE',
    edgeId: req.params.edgeId,
    patch,
  })

  res.status(202).json({ id: req.params.edgeId, ...patch })
})

treesRouter.delete('/:id/edges/:edgeId', async (req, res) => {
  await requireTreeRole(req.params.id, req.user!.sub, 'EDITOR')
  await emitTreeEvent(req.params.id, req.user!.sub, { kind: 'EDGE_DELETE', edgeId: req.params.edgeId })
  res.status(202).json({ queued: true })
})

treesRouter.post('/:id/invites', async (req, res) => {
  const membership = await requireTreeRole(req.params.id, req.user!.sub, 'EDITOR')
  const { role, expiresInDays } = createInviteSchema.parse(req.body)
  if (ROLE_RANK[role] > ROLE_RANK[membership.role]) {
    throw new HttpError(403, "Can't grant a role higher than your own")
  }
  const invite = await prisma.treeInvite.create({
    data: {
      treeId: req.params.id,
      role,
      token: nanoid(12),
      expiresAt: expiresInDays ? new Date(Date.now() + expiresInDays * 86_400_000) : null,
    },
  })
  res.status(201).json({ token: invite.token, role: invite.role, expiresAt: invite.expiresAt })
})

treesRouter.post('/join/:token', async (req, res) => {
  const invite = await prisma.treeInvite.findUnique({ where: { token: req.params.token } })
  if (!invite || (invite.expiresAt && invite.expiresAt < new Date())) {
    throw new HttpError(404, 'Invite not found or expired')
  }
  const membership = await prisma.treeMember.upsert({
    where: { treeId_userId: { treeId: invite.treeId, userId: req.user!.sub } },
    update: {},
    create: { treeId: invite.treeId, userId: req.user!.sub, role: invite.role },
  })
  const tree = await prisma.familyTree.findUniqueOrThrow({ where: { id: invite.treeId } })
  res.json({ id: tree.id, name: tree.name, role: membership.role })
})

treesRouter.patch('/:id/members/:userId', async (req, res) => {
  await requireTreeRole(req.params.id, req.user!.sub, 'ADMIN')
  const { role } = updateMemberSchema.parse(req.body)
  const membership = await prisma.treeMember.update({
    where: { treeId_userId: { treeId: req.params.id, userId: req.params.userId } },
    data: { role },
  })
  res.json({ userId: membership.userId, role: membership.role })
})
