import { Router } from 'express'
import { nanoid } from 'nanoid'
import { Prisma, type TreeInvite } from '../generated/prisma/client.js'
import { prisma } from '../prisma.js'
import { requireAuth } from '../middleware/auth.js'
import { findMembership, requireTreeRole } from '../lib/roles.js'
import { membersAsSeenBy, peopleMarkedByOthers } from '../lib/memberView.js'
import { mayWritePerson } from '../lib/personWritePolicy.js'
import {
  assertCanChangeRole,
  assertCanGrant,
  assertCanRemove,
  atLeast,
  canManageInvite,
  effectiveRole,
  rolesAbove,
} from '../lib/memberPolicy.js'
import { mintWsTicket } from '../lib/wsTickets.js'
import { HttpError } from '../middleware/errorHandler.js'
import { CONFIRM_TO_INVITE } from '../lib/authCopy.js'
import {
  createEdgeSchema,
  createInviteSchema,
  createPersonSchema,
  createTreeSchema,
  markSelfSchema,
  parsePhotoAddress,
  positionsSchema,
  updateEdgeSchema,
  updateMemberSchema,
  updatePersonSchema,
  updateTreeSchema,
} from '../lib/validation.js'
import { emitTreeEvent } from '../services/emitTreeEvent.js'
import { closeDeletedTree, closeMemberSockets, roomHasPerson } from '../ws/yjsRooms.js'
import type { RelationEdge } from '../ws/types.js'
import { prismaPhotoStore } from '../photos/prismaPhotoStore.js'
import { photosRouter } from './photos.js'

export const treesRouter = Router()
treesRouter.use(requireAuth)
treesRouter.use('/:id/photos', photosRouter)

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
    // An example tree has every account in it: each viewer sees only themselves.
    members: membersAsSeenBy(tree.isExample ? tree.members.filter((m) => m.userId === viewerId) : tree.members, viewerId),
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

// The half of the photo field rule that needs the database: the schema has
// already held the value to '' or an address, and this holds the address to a
// photo that exists in this same tree. Create needs it as much as update does:
// undoing a removal re-creates the person with the photo they had.
async function assertPhotoInTree(treeId: string, photoUrl: string | undefined): Promise<void> {
  if (!photoUrl) return
  const address = parsePhotoAddress(photoUrl)
  const found =
    address !== null &&
    address.treeId === treeId &&
    (await prisma.photo.count({ where: { id: address.photoId, treeId } })) > 0
  if (!found) throw new HttpError(400, 'That photo is not in this tree')
}

function isPrismaError(err: unknown, code: string): boolean {
  return err instanceof Prisma.PrismaClientKnownRequestError && err.code === code
}

treesRouter.get('/', async (req, res) => {
  // Example trees are open to every account: make the membership real, so every
  // other route (sockets, photos, the mark) treats it like any other VIEWER one.
  const examples = await prisma.familyTree.findMany({ where: { isExample: true }, select: { id: true } })
  if (examples.length) {
    await prisma.treeMember.createMany({
      data: examples.map((t) => ({ treeId: t.id, userId: req.user!.sub, role: 'VIEWER' as const })),
      skipDuplicates: true,
    })
  }
  const memberships = await prisma.treeMember.findMany({
    where: { userId: req.user!.sub },
    include: { tree: true },
    orderBy: { tree: { updatedAt: 'desc' } },
  })
  res.json({
    trees: memberships.map((m) => ({
      id: m.tree.id,
      name: m.tree.name,
      role: effectiveRole(m.role, m.tree.ownerId === req.user!.sub),
      updatedAt: m.tree.updatedAt,
    })),
  })
})

treesRouter.post('/', async (req, res) => {
  const { name } = createTreeSchema.parse(req.body)
  // The person a tree starts with is its creator, so they are marked as it in
  // the same transaction: nobody has to say "This is me" in a tree they made.
  const tree = await prisma.$transaction(async (tx) => {
    const created = await tx.familyTree.create({ data: { name, ownerId: req.user!.sub } })
    const person = await tx.person.create({
      data: { name: 'Your Name', birth: '', death: '', notes: '', photoUrl: '', sex: '', x: 100, y: 100, treeId: created.id },
    })
    await tx.treeMember.create({ data: { treeId: created.id, userId: req.user!.sub, role: 'ADMIN', personId: person.id } })
    return created
  })
  res.status(201).json({ id: tree.id, name: tree.name, role: 'OWNER' as const, updatedAt: tree.updatedAt })
})

treesRouter.get('/:id', async (req, res) => {
  const membership = await requireTreeRole(req.params.id, req.user!.sub, 'VIEWER')
  const tree = await loadFullTree(req.params.id)
  res.json({
    ...serializeTree(tree, req.user!.sub),
    myRole: membership.role,
    // The caller's own mark, and the bare people others have marked: never
    // which account marked which person.
    myPersonId: membership.personId,
    takenPersonIds: peopleMarkedByOthers(tree.members, req.user!.sub),
  })
})

treesRouter.patch('/:id', async (req, res) => {
  await requireTreeRole(req.params.id, req.user!.sub, 'EDITOR')
  const data = updateTreeSchema.parse(req.body)
  if (data.name) {
    await emitTreeEvent(req.params.id, req.user!.sub, { kind: 'TREE_RENAME', name: data.name })
  }
  res.status(202).json({ queued: true })
})

// Owner only. A tree's delete takes its EventLog with it, so nothing can bring it
// back, and that is not a call any admin the owner invited should get to make.
treesRouter.delete('/:id', async (req, res) => {
  await requireTreeRole(req.params.id, req.user!.sub, 'OWNER')
  await prisma.familyTree.delete({ where: { id: req.params.id } })
  closeDeletedTree(req.params.id)
  // After the commit. For Postgres the cascade has already taken the photos; an
  // adapter whose bytes live elsewhere removes them here.
  await prismaPhotoStore.removeTree(req.params.id)
  res.status(204).end()
})

treesRouter.post('/:id/persons', async (req, res) => {
  await requireTreeRole(req.params.id, req.user!.sub, 'EDITOR')
  const data = createPersonSchema.parse(req.body ?? {})
  await assertPhotoInTree(req.params.id, data.photoUrl)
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

// Any member reaches this route; the person-write policy decides the rest. An
// editor writes anything, and a member below that only the photo on the person
// they marked as themselves. Every other person and edge route stays at editor.
treesRouter.patch('/:id/persons/:personId', async (req, res) => {
  const membership = await requireTreeRole(req.params.id, req.user!.sub, 'VIEWER')
  const patch = updatePersonSchema.parse(req.body)
  const ownPerson = membership.personId !== null && membership.personId === req.params.personId
  if (!mayWritePerson({ role: membership.role, ownPerson, fields: Object.keys(patch) })) {
    throw new HttpError(403, ownPerson ? 'You can change only the photo on yourself' : 'Insufficient permissions for this tree')
  }
  await assertPhotoInTree(req.params.id, patch.photoUrl)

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

/** Live links: not revoked, not expired, and with a join left on them. */
function activeInvites(treeId: string): Prisma.TreeInviteWhereInput {
  return {
    treeId,
    revokedAt: null,
    expiresAt: { gt: new Date() },
    useCount: { lt: prisma.treeInvite.fields.maxUses },
  }
}

// Never the token: a link is only ever shown to whoever just made it.
function serializeInvite(invite: TreeInvite & { createdBy: { id: string; name: string | null } | null }) {
  return {
    id: invite.id,
    role: invite.role,
    createdAt: invite.createdAt,
    expiresAt: invite.expiresAt,
    maxUses: invite.maxUses,
    useCount: invite.useCount,
    quiz: invite.quiz,
    createdBy: invite.createdBy ? { userId: invite.createdBy.id, name: invite.createdBy.name } : null,
  }
}

treesRouter.post('/:id/invites', async (req, res) => {
  const membership = await requireTreeRole(req.params.id, req.user!.sub, 'EDITOR')
  // On the caller, not the tree: an account the purge may delete cannot hand
  // out links, so the purge never takes anyone else's work with it. Joining by
  // a link needs no confirmation.
  const caller = await prisma.user.findUnique({ where: { id: req.user!.sub }, select: { confirmBy: true } })
  if (caller?.confirmBy) throw new HttpError(403, CONFIRM_TO_INVITE)
  const { role, expiresInDays, maxUses, quiz } = createInviteSchema.parse(req.body)
  assertCanGrant(membership.role, role)
  const invite = await prisma.treeInvite.create({
    data: {
      treeId: req.params.id,
      role,
      token: nanoid(12),
      createdById: req.user!.sub,
      expiresAt: new Date(Date.now() + expiresInDays * 86_400_000),
      maxUses,
      quiz,
    },
  })
  res.status(201).json({
    id: invite.id,
    token: invite.token,
    role: invite.role,
    expiresAt: invite.expiresAt,
    maxUses: invite.maxUses,
    useCount: invite.useCount,
    quiz: invite.quiz,
  })
})

// Admins see every live link to the tree; an editor, the ones they made.
treesRouter.get('/:id/invites', async (req, res) => {
  const membership = await requireTreeRole(req.params.id, req.user!.sub, 'EDITOR')
  const invites = await prisma.treeInvite.findMany({
    where: {
      ...activeInvites(req.params.id),
      ...(atLeast(membership.role, 'ADMIN') ? {} : { createdById: req.user!.sub }),
    },
    include: { createdBy: { select: { id: true, name: true } } },
    orderBy: { createdAt: 'desc' },
  })
  res.json({ invites: invites.map(serializeInvite) })
})

treesRouter.delete('/:id/invites/:inviteId', async (req, res) => {
  const membership = await requireTreeRole(req.params.id, req.user!.sub, 'EDITOR')
  const invite = await prisma.treeInvite.findFirst({ where: { id: req.params.inviteId, treeId: req.params.id } })
  if (!invite) throw new HttpError(404, 'Invite not found')
  if (!canManageInvite({ userId: req.user!.sub, role: membership.role }, invite)) {
    throw new HttpError(403, 'Only an admin or whoever made this link can revoke it')
  }
  if (!invite.revokedAt) {
    await prisma.treeInvite.update({ where: { id: invite.id }, data: { revokedAt: new Date() } })
  }
  res.status(204).end()
})

treesRouter.post('/join/:token', async (req, res) => {
  const userId = req.user!.sub
  const unusable = () => new HttpError(404, 'This invite link has expired or been used up')

  const join = () =>
    prisma.$transaction(async (tx) => {
      const now = new Date()
      const invite = await tx.treeInvite.findUnique({ where: { token: req.params.token } })
      if (!invite || invite.revokedAt || invite.expiresAt <= now) throw unusable()

      // Already in: costs the link nothing, and never changes their role — a
      // member who was demoted does not get the old role back from an old link.
      const existing = await tx.treeMember.findUnique({ where: { treeId_userId: { treeId: invite.treeId, userId } } })
      if (existing) return { membership: existing, quiz: invite.quiz }

      // The condition is the claim. Two people taking the last join both get
      // here; the row lock lets one update through and the other matches nothing.
      const claimed = await tx.treeInvite.updateMany({
        where: {
          id: invite.id,
          revokedAt: null,
          expiresAt: { gt: now },
          useCount: { lt: tx.treeInvite.fields.maxUses },
        },
        data: { useCount: { increment: 1 } },
      })
      if (claimed.count === 0) throw unusable()

      const membership = await tx.treeMember.create({ data: { treeId: invite.treeId, userId, role: invite.role } })
      return { membership, quiz: invite.quiz }
    })

  let joined
  try {
    joined = await join()
  } catch (err) {
    // The same person joining twice at once: the loser's transaction, and the
    // join it claimed, roll back, and the winner's membership is the answer.
    if (!(err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002')) throw err
    joined = await join()
  }

  const { membership, quiz } = joined
  const tree = await prisma.familyTree.findUniqueOrThrow({ where: { id: membership.treeId } })
  // The link's flag, not the member's history: re-using a quiz link answers true.
  res.json({ id: tree.id, name: tree.name, role: effectiveRole(membership.role, tree.ownerId === userId), quiz })
})

async function findMember(treeId: string, userId: string) {
  const member = await findMembership(treeId, userId)
  if (!member) throw new HttpError(404, 'Member not found')
  return member
}

// For the people-with-access panel, which only admins see. Four digits of the
// phone are enough to tell two relatives with one name apart. An account with
// no phone gets null, and not its email in its place: members never see that.
treesRouter.get('/:id/members', async (req, res) => {
  await requireTreeRole(req.params.id, req.user!.sub, 'ADMIN')
  const tree = await prisma.familyTree.findUniqueOrThrow({
    where: { id: req.params.id },
    select: {
      ownerId: true,
      members: {
        include: { user: { select: { name: true, phone: true } }, person: { select: { id: true, name: true } } },
        orderBy: { joinedAt: 'asc' },
      },
    },
  })
  res.json({
    members: tree.members.map((m) => ({
      userId: m.userId,
      name: m.user.name,
      phoneLast4: m.user.phone?.slice(-4) ?? null,
      role: effectiveRole(m.role, m.userId === tree.ownerId),
      joinedAt: m.joinedAt,
      // Whom they marked, so an admin can spot a wrong box and clear it.
      person: m.person,
    })),
  })
})

// Changes a member's role, clears their mark, or both. Clearing only: the
// schema refuses any personId but null, since an admin cannot say on someone's
// behalf which person they are. The owner's role is fixed; their mark is a
// mark like anyone's.
treesRouter.patch('/:id/members/:userId', async (req, res) => {
  await requireTreeRole(req.params.id, req.user!.sub, 'ADMIN')
  const { role, personId } = updateMemberSchema.parse(req.body)
  const target = await findMember(req.params.id, req.params.userId)
  if (role !== undefined) assertCanChangeRole({ isOwner: target.isOwner })

  const [membership] = await prisma.$transaction([
    prisma.treeMember.update({
      where: { id: target.id },
      data: { ...(role !== undefined ? { role } : {}), ...(personId === null ? { personId: null } : {}) },
    }),
    // A link they made can no longer grant more than they now hold.
    ...(role !== undefined
      ? [
          prisma.treeInvite.updateMany({
            where: { treeId: req.params.id, createdById: target.userId, revokedAt: null, role: { in: rolesAbove(role) } },
            data: { revokedAt: new Date() },
          }),
        ]
      : []),
  ])
  // Nothing to tell their open sockets: no socket can write (ws/clientInput.ts),
  // and every role may read. A cleared mark is membership data, not tree
  // content, so it is not broadcast either; the member learns it on next open.
  res.json({ userId: membership.userId, role: membership.role, personId: membership.personId })
})

// "This is me", and "This isn't me" with no person. A mark is membership data:
// no tree event, nothing in the live document or the event log, no broadcast.
// The unique index on TreeMember.personId is the rule that one person has one
// member, so the loser of two marks at once lands on the same 409 as a person
// who was already taken.
treesRouter.put('/:id/me', async (req, res) => {
  const membership = await requireTreeRole(req.params.id, req.user!.sub, 'VIEWER')
  const { personId } = markSelfSchema.parse(req.body)
  const notInTree = () => new HttpError(400, 'That person is not in this tree')
  // Postgres, not the live room: the mark's foreign key needs the row, and a
  // person added moments ago is in the room ~100 ms before the drain writes it.
  if (personId !== null && (await prisma.person.count({ where: { id: personId, treeId: req.params.id } })) === 0) {
    throw notInTree()
  }

  try {
    await prisma.treeMember.update({ where: { id: membership.id }, data: { personId } })
  } catch (err) {
    if (isPrismaError(err, 'P2002')) throw new HttpError(409, 'someone else has just said this is them')
    // The person was removed between the check above and the write.
    if (isPrismaError(err, 'P2003')) throw notInTree()
    // Their membership went (left, or removed) in the same moment.
    if (isPrismaError(err, 'P2025')) throw new HttpError(404, 'Tree not found')
    throw err
  }
  res.json({ personId })
})

// Removing yourself is leaving the tree.
treesRouter.delete('/:id/members/:userId', async (req, res) => {
  const actor = await requireTreeRole(req.params.id, req.user!.sub, 'VIEWER')
  const target = req.params.userId === actor.userId ? actor : await findMember(req.params.id, req.params.userId)
  assertCanRemove(
    { userId: actor.userId, role: actor.role },
    { userId: target.userId, isOwner: target.isOwner },
  )

  await prisma.$transaction([
    prisma.treeMember.delete({ where: { id: target.id } }),
    // Their links are the ones most likely still in their hands. Links other
    // people made keep working; the panel lists them for an admin to revoke.
    prisma.treeInvite.updateMany({
      where: { treeId: req.params.id, createdById: target.userId, revokedAt: null },
      data: { revokedAt: new Date() },
    }),
    prisma.wsTicket.deleteMany({ where: { treeId: req.params.id, userId: target.userId } }),
  ])
  // After the commit, as with a tree delete: a removal that failed must not have
  // thrown anybody out.
  closeMemberSockets(req.params.id, target.userId)
  res.status(204).end()
})

// The pass a client trades for its socket, in place of putting its access token
// in the upgrade URL. See lib/wsTickets.ts.
treesRouter.post('/:id/ws-ticket', async (req, res) => {
  await requireTreeRole(req.params.id, req.user!.sub, 'VIEWER')
  const ticket = await mintWsTicket(req.params.id, req.user!.sub, new Date(req.user!.exp * 1000))
  res.status(201).json({ ticket })
})
