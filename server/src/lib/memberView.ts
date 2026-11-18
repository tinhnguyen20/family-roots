import type { TreeRole } from '../generated/prisma/client.js'

interface MemberRow {
  userId: string
  role: TreeRole
  /** phone is null for an account that signs in only by email. */
  user: { name: string | null; phone: string | null }
}

/**
 * A tree's member list as one member is allowed to see it.
 *
 * Every member reads this list, a VIEWER on a forwarded invite link included,
 * so a phone number in it is a phone number handed to the whole family. Each
 * caller gets their own back and nobody else's. ADMINs are no exception: an
 * ADMIN invite link forwards as easily as any other.
 *
 * Pure, and imports no prisma client, so the test suite needs no database.
 */
export function membersAsSeenBy(members: MemberRow[], viewerId: string) {
  return members.map((m) => ({
    userId: m.userId,
    name: m.user.name,
    role: m.role,
    // Spread rather than `phone: own ? … : undefined`, so another member's row
    // carries no phone key at all, not even an empty one.
    ...(m.userId === viewerId ? { phone: m.user.phone } : {}),
  }))
}

/**
 * The people other members have marked as themselves, so a tree can stop
 * offering them. Bare person ids: which account marked which person is kept
 * between that member and the admins (docs/specs/person-photos.md, "The mark").
 */
export function peopleMarkedByOthers(members: { userId: string; personId: string | null }[], viewerId: string): string[] {
  return members.flatMap((m) => (m.userId !== viewerId && m.personId ? [m.personId] : []))
}
