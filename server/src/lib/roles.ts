import { prisma } from '../prisma.js'
import { HttpError } from '../middleware/errorHandler.js'
import { atLeast, effectiveRole, type AccessRole } from './memberPolicy.js'

/**
 * Someone's membership of a tree, with `role` as the API states it (OWNER for
 * the tree's owner), or null if they are not in it.
 *
 * Asked of the tree, not of the membership. A membership loaded with its tree
 * is two queries, and a tree deleted between them makes Prisma throw instead of
 * answering; from this side the member list just comes back empty.
 */
export async function findMembership(treeId: string, userId: string) {
  const tree = await prisma.familyTree.findUnique({
    where: { id: treeId },
    select: { ownerId: true, members: { where: { userId } } },
  })
  const membership = tree?.members[0]
  if (!tree || !membership) return null
  const isOwner = tree.ownerId === userId
  return { ...membership, isOwner, role: effectiveRole(membership.role, isOwner) }
}

export async function requireTreeRole(treeId: string, userId: string, minRole: AccessRole) {
  const membership = await findMembership(treeId, userId)
  // 404 (not 403) for non-members so we don't reveal that a tree id exists
  if (!membership) throw new HttpError(404, 'Tree not found')
  if (!atLeast(membership.role, minRole)) {
    throw new HttpError(403, minRole === 'OWNER' ? "Only the tree's owner can do that" : 'Insufficient permissions for this tree')
  }
  return membership
}
