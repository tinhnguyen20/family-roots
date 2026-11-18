/**
 * Who may do what to a Tree — the one place that answers it.
 *
 * Everything that gates on access asks this module by name: the editor asks
 * whether to offer a control, TreeSession asks before it writes, and the share
 * sheet asks what a role is called. Nothing anywhere else compares roles, ranks
 * them, or branches on one — a `role === 'viewer'` outside this file is the bug
 * this module exists to prevent, because the next role added would have to find
 * every one of those.
 *
 * Extending it:
 *
 *  - A new capability is an entry in PERMISSIONS, the roles that hold it, and
 *    the call site that asks `can(role, it)`.
 *  - A new role is one entry in ROLES — a label, the wire spelling the server
 *    uses, and the set of permissions it holds — written in its place in that
 *    table, weakest first. Everything that walks the roles walks those keys.
 *
 * Roles hold a *set*, not a rank. The sets happen to nest today, which is what
 * the ladder test pins, but nothing here requires the next role to sit on the
 * ladder: a role that may arrange a tree without editing anyone in it is spelled
 * by giving it those permissions and no others.
 *
 * Least privilege is the tie-breaker everywhere: a role this bundle does not
 * recognise reads as `viewer`, and an unknown permission is refused.
 *
 * Plain TypeScript: no React, no fetch. The server enforces the same rules in
 * `server/src/lib/roles.ts`; this is what keeps the UI from offering what the
 * server would refuse.
 */

/** Every capability the app gates on. */
export const PERMISSIONS = [
  'viewTree',
  'comment',
  /** A person's own details: their fields, their position, adding and removing them. */
  'editPerson',
  /** The links between people: parents, partners, children. */
  'editRelationships',
  'renameTree',
  /** Mint an invite link to this tree. */
  'invite',
  /** Change what role somebody else holds, or take their access away. */
  'manageMembers',
  /** Take yourself out of the tree. Everyone but its owner, who would leave it ownerless. */
  'leaveTree',
  /** Destroy the whole tree — everyone in it, every relationship, for every member. */
  'deleteTree',
  /** Say which person in the tree is you ("This is me"), move that mark, or take it back. */
  'markSelf',
  /** Add, change and remove the photo on your own person, and nothing else on them. */
  'editOwnPhoto',
] as const

export type Permission = (typeof PERMISSIONS)[number]

/** How the server spells a role. */
export type WireRole = 'VIEWER' | 'COMMENTER' | 'EDITOR' | 'ADMIN' | 'OWNER'

export interface RoleDefinition {
  /** What a person is shown, in the share sheet and the dashboard. */
  label: string
  wire: WireRole
  permissions: readonly Permission[]
  /** Whether a link or another member may hand this role out. */
  grantable: boolean
}

// Written as a ladder because today's roles are one: each rung names what it
// adds. A role that is not on the ladder just spells its own array instead.
const VIEWER = ['viewTree', 'leaveTree', 'markSelf', 'editOwnPhoto'] as const
const COMMENTER = [...VIEWER, 'comment'] as const
const EDITOR = [...COMMENTER, 'editPerson', 'editRelationships', 'renameTree', 'invite'] as const
const ADMIN = [...EDITOR, 'manageMembers'] as const
// Off the ladder by one rung: everything an admin may do, and deleting the tree,
// but not leaving it. The server knows the owner by FamilyTree.ownerId, so this
// role is never stored and never handed out, only reported.
const OWNER = [...ADMIN.filter((p) => p !== 'leaveTree'), 'deleteTree'] as const

/**
 * Declared weakest first: this order *is* the order the picker cycles through,
 * because ROLE_LIST is these keys. One list, so a role cannot be added to the
 * table and missed by everything that walks it.
 */
export const ROLES = {
  viewer: { label: 'Can view', wire: 'VIEWER', permissions: VIEWER, grantable: true },
  // Nothing reads `comment` yet — there are no comments to write. It is what
  // makes COMMENTER a role rather than a second spelling of VIEWER, and the
  // server already hands it out.
  commenter: { label: 'Can comment', wire: 'COMMENTER', permissions: COMMENTER, grantable: true },
  editor: { label: 'Can edit', wire: 'EDITOR', permissions: EDITOR, grantable: true },
  admin: { label: 'Admin', wire: 'ADMIN', permissions: ADMIN, grantable: true },
  owner: { label: 'Owner', wire: 'OWNER', permissions: OWNER, grantable: false },
} as const satisfies Record<string, RoleDefinition>

export type Role = keyof typeof ROLES

/** Every role, weakest first — see the note on ROLES. */
export const ROLE_LIST: Role[] = Object.keys(ROLES) as Role[]

/**
 * What someone with no known role gets. A tree that has not loaded yet, and a
 * role this bundle does not recognise, both land here: reading is safe, and
 * being wrong the other way would offer edits the server refuses.
 */
export const DEFAULT_ROLE: Role = 'viewer'

export function can(role: Role, permission: Permission): boolean {
  return (ROLES[role].permissions as readonly string[]).includes(permission)
}

/**
 * May this member change this person's photo? Yes if they may edit people at
 * all, or if they may edit their own photo and this is the person they marked
 * as themselves (`myPersonId`, null when they have marked nobody). The entry
 * asks it before offering the photo control, and the session before it writes.
 */
export function mayChangePhoto(role: Role, personId: string, myPersonId: string | null): boolean {
  if (can(role, 'editPerson')) return true
  return can(role, 'editOwnPhoto') && myPersonId !== null && personId === myPersonId
}

/**
 * The roles someone holding `role` may hand out, weakest first: the grantable
 * ones up to their own. The same ceiling the server puts on an invite, which is
 * a rank, so this walks ROLE_LIST's order rather than comparing sets.
 */
export function grantableBy(role: Role): Role[] {
  const ceiling = ROLE_LIST.indexOf(role)
  return ROLE_LIST.filter((r, i) => ROLES[r].grantable && i <= ceiling)
}

export function labelOf(role: Role): string {
  return ROLES[role].label
}

export function wireOf(role: Role): WireRole {
  return ROLES[role].wire
}

const BY_WIRE = new Map<string, Role>(ROLE_LIST.map((role) => [ROLES[role].wire, role]))

/**
 * The one place a wire role becomes a Role. A spelling this bundle has not heard
 * of — a newer server, a retired role — degrades to DEFAULT_ROLE rather than
 * throwing or being carried around as something it is not.
 */
export function roleFromWire(wire: string | null | undefined): Role {
  if (wire === null || wire === undefined) return DEFAULT_ROLE
  return BY_WIRE.get(wire) ?? DEFAULT_ROLE
}
