import type { TreeRole } from '../generated/prisma/client.js'
import { HttpError } from '../middleware/errorHandler.js'

/**
 * Who may change whose access to a tree. Pure: the routes look the facts up and
 * this decides, so every rule here is tested without a database.
 *
 * The owner is not a TreeRole. FamilyTree.ownerId says who it is and nothing else
 * can: their membership row still reads ADMIN, so an admin changing roles, or an
 * old server, has no way to take the tree from them. OWNER is what the API calls
 * them, and the rank that only they hold.
 */
export type AccessRole = TreeRole | 'OWNER'

const RANK: Record<AccessRole, number> = { VIEWER: 0, COMMENTER: 1, EDITOR: 2, ADMIN: 3, OWNER: 4 }

const TREE_ROLES: TreeRole[] = ['VIEWER', 'COMMENTER', 'EDITOR', 'ADMIN']

export function atLeast(role: AccessRole, min: AccessRole): boolean {
  return RANK[role] >= RANK[min]
}

export function effectiveRole(memberRole: TreeRole, isOwner: boolean): AccessRole {
  return isOwner ? 'OWNER' : memberRole
}

/** The stored roles that outrank `role` — what a member's invites may no longer grant once they hold it. */
export function rolesAbove(role: TreeRole): TreeRole[] {
  return TREE_ROLES.filter((r) => RANK[r] > RANK[role])
}

/** Nobody hands out more than they hold, by invite or otherwise. */
export function assertCanGrant(actor: AccessRole, granted: TreeRole): void {
  if (!atLeast(actor, granted)) throw new HttpError(403, "Can't grant a role higher than your own")
}

export function assertCanChangeRole(target: { isOwner: boolean }): void {
  if (target.isOwner) throw new HttpError(403, "The owner's role can't be changed")
}

/**
 * Removing yourself is leaving, which anyone but the owner may do. Removing
 * somebody else takes an admin, and nobody removes the owner: a tree with no
 * owner is a tree nobody can delete.
 */
export function assertCanRemove(
  actor: { userId: string; role: AccessRole },
  target: { userId: string; isOwner: boolean },
): void {
  const leaving = actor.userId === target.userId
  if (target.isOwner) {
    throw new HttpError(403, leaving ? "The owner can't leave their own tree" : "The owner can't be removed")
  }
  if (!leaving && !atLeast(actor.role, 'ADMIN')) {
    throw new HttpError(403, 'Insufficient permissions for this tree')
  }
}

/** An admin answers for every link to the tree; anyone else, for the ones they made. */
export function canManageInvite(actor: { userId: string; role: AccessRole }, invite: { createdById: string | null }): boolean {
  return atLeast(actor.role, 'ADMIN') || invite.createdById === actor.userId
}
