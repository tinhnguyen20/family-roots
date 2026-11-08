import type { TreeRole } from '@prisma/client'
import { effectiveRole } from './memberPolicy.js'

interface MemberRow {
  userId: string
  role: TreeRole
  user: { name: string | null; phone: string }
}

/**
 * A tree's member list as one member is allowed to see it.
 *
 * Every member reads this list, a VIEWER on a forwarded invite link included,
 * so a phone number in it is a phone number handed to the whole family. Each
 * caller gets their own back and nobody else's. ADMINs are no exception: an
 * ADMIN invite link forwards as easily as any other.
 *
 * Roles read as the API states them: OWNER for the tree's owner, whose row
 * still says ADMIN.
 *
 * Pure, and imports no prisma client, so the test suite needs no database.
 */
export function membersAsSeenBy(members: MemberRow[], viewerId: string, ownerId: string) {
  return members.map((m) => ({
    userId: m.userId,
    name: m.user.name,
    role: effectiveRole(m.role, m.userId === ownerId),
    // Spread rather than `phone: own ? … : undefined`, so another member's row
    // carries no phone key at all, not even an empty one.
    ...(m.userId === viewerId ? { phone: m.user.phone } : {}),
  }))
}
