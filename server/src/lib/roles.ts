import type { TreeRole } from '@prisma/client'
import { prisma } from '../prisma.js'
import { HttpError } from '../middleware/errorHandler.js'

const RANK: Record<TreeRole, number> = { VIEWER: 0, COMMENTER: 1, EDITOR: 2, ADMIN: 3 }

export async function requireTreeRole(treeId: string, userId: string, minRole: TreeRole) {
  const membership = await prisma.treeMember.findUnique({
    where: { treeId_userId: { treeId, userId } },
  })
  // 404 (not 403) for non-members so we don't reveal that a tree id exists
  if (!membership) throw new HttpError(404, 'Tree not found')
  if (RANK[membership.role] < RANK[minRole]) {
    throw new HttpError(403, 'Insufficient permissions for this tree')
  }
  return membership
}
