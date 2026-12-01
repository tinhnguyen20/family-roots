import { apiFetch } from '../auth/api'
import { roleFromWire, wireOf, type Role, type WireRole } from './permissions'
import { normalizePerson, type RawPerson } from './person'
import { normalizeEdge, type NewEdge, type UnionPatch } from './relations'
import type { EdgeKind, Marks, PersonNode, RelationEdge } from './types'

/** SPOUSE is what rows written before unions existed say; the server still sends it. */
type BackendEdgeKind = 'UNION' | 'PARENT' | 'SPOUSE'

const KIND_TO_BACKEND = { union: 'UNION', parent: 'PARENT' } as const satisfies Record<EdgeKind, string>
const KIND_FROM_BACKEND: Record<BackendEdgeKind, EdgeKind> = {
  UNION: 'union',
  SPOUSE: 'union',
  PARENT: 'parent',
}

/**
 * The REST snapshot's person is the same half-known shape the Yjs map delivers —
 * same optional fields, for the same reason — so it is the same type, and
 * normalizePerson is the one place either of them is repaired.
 */
type PersonDTO = RawPerson

interface EdgeDTO {
  id: string
  fromId: string
  toId: string
  kind: BackendEdgeKind
  unionKind?: string | null
  since?: string | null
  until?: string | null
}

interface TreeMemberDTO {
  userId: string
  // Only on the caller's own row, and null if that account has no phone.
  phone?: string | null
  name: string | null
  role: WireRole
}

export interface TreeSummary {
  id: string
  name: string
  role: Role
  updatedAt: string
}

export interface TreeDetail {
  id: string
  name: string
  nodes: PersonNode[]
  edges: RelationEdge[]
  myRole: Role
  marks: Marks
  members: TreeMemberDTO[]
}

function toPersonNode(p: PersonDTO): PersonNode {
  return normalizePerson(p)
}

function toRelationEdge(e: EdgeDTO): RelationEdge {
  return normalizeEdge({
    id: e.id,
    from: e.fromId,
    to: e.toId,
    kind: KIND_FROM_BACKEND[e.kind],
    unionKind: e.unionKind,
    since: e.since,
    until: e.until,
  })
}

export async function listTrees(): Promise<TreeSummary[]> {
  const { trees } = await apiFetch<{ trees: { id: string; name: string; role: WireRole; updatedAt: string }[] }>('/trees')
  return trees.map((t) => ({ id: t.id, name: t.name, role: roleFromWire(t.role), updatedAt: t.updatedAt }))
}

export async function createTree(name: string): Promise<TreeSummary> {
  const t = await apiFetch<{ id: string; name: string; role: WireRole; updatedAt: string }>('/trees', {
    method: 'POST',
    body: JSON.stringify({ name }),
  })
  return { id: t.id, name: t.name, role: roleFromWire(t.role), updatedAt: t.updatedAt }
}

export async function getTree(treeId: string): Promise<TreeDetail> {
  const t = await apiFetch<{
    id: string
    name: string
    persons: PersonDTO[]
    edges: EdgeDTO[]
    members: TreeMemberDTO[]
    myRole: WireRole
    myPersonId?: string | null
    takenPersonIds?: string[]
  }>(`/trees/${treeId}`)
  return {
    id: t.id,
    name: t.name,
    nodes: t.persons.map(toPersonNode),
    edges: t.edges.map(toRelationEdge),
    myRole: roleFromWire(t.myRole),
    // The wire's myPersonId and takenPersonIds, absent from a server older than
    // marks: nobody has marked anybody there.
    marks: { mine: t.myPersonId ?? null, taken: t.takenPersonIds ?? [] },
    members: t.members,
  }
}

/**
 * Store a picture in this tree: its raw bytes, typed by the Blob (image/jpeg or
 * image/png), never a form. Resolves with the photo address the server minted.
 */
export async function uploadPhoto(treeId: string, picture: Blob): Promise<string> {
  const { address } = await apiFetch<{ address: string }>(`/trees/${treeId}/photos`, {
    method: 'POST',
    body: picture,
    headers: { 'Content-Type': picture.type },
  })
  return address
}

/** Mark a person as this member ("This is me"), or nobody. Resolves with the person now marked. */
export async function markSelf(treeId: string, personId: string | null): Promise<string | null> {
  const marked = await apiFetch<{ personId: string | null }>(`/trees/${treeId}/me`, {
    method: 'PUT',
    body: JSON.stringify({ personId }),
  })
  return marked.personId
}

export function updateTreeName(treeId: string, name: string): Promise<void> {
  return apiFetch(`/trees/${treeId}`, { method: 'PATCH', body: JSON.stringify({ name }) })
}

export function deleteTree(treeId: string): Promise<void> {
  return apiFetch(`/trees/${treeId}`, { method: 'DELETE' })
}

export async function createPerson(treeId: string, patch: Partial<Omit<PersonNode, 'id'>>): Promise<PersonNode> {
  const p = await apiFetch<PersonDTO>(`/trees/${treeId}/persons`, { method: 'POST', body: JSON.stringify(patch) })
  return toPersonNode(p)
}

export async function updatePerson(
  treeId: string,
  personId: string,
  patch: Partial<Omit<PersonNode, 'id'>>,
): Promise<PersonNode> {
  const p = await apiFetch<PersonDTO>(`/trees/${treeId}/persons/${personId}`, {
    method: 'PATCH',
    body: JSON.stringify(patch),
  })
  return toPersonNode(p)
}

export function deletePerson(treeId: string, personId: string): Promise<void> {
  return apiFetch(`/trees/${treeId}/persons/${personId}`, { method: 'DELETE' })
}

/** Auto-layout's batched move: one request for every repositioned node. */
export function updatePositions(treeId: string, positions: Record<string, { x: number; y: number }>): Promise<void> {
  return apiFetch(`/trees/${treeId}/persons/positions`, { method: 'PATCH', body: JSON.stringify(positions) })
}

export async function createEdge(treeId: string, edge: NewEdge): Promise<RelationEdge> {
  const e = await apiFetch<EdgeDTO>(`/trees/${treeId}/edges`, {
    method: 'POST',
    body: JSON.stringify({
      fromId: edge.from,
      toId: edge.to,
      kind: KIND_TO_BACKEND[edge.kind],
      unionKind: edge.unionKind,
      since: edge.since,
      until: edge.until,
    }),
  })
  return toRelationEdge(e)
}

/** Change what an existing union is: its kind, or when it started or ended. */
export function updateEdge(treeId: string, edgeId: string, patch: UnionPatch): Promise<void> {
  return apiFetch(`/trees/${treeId}/edges/${edgeId}`, { method: 'PATCH', body: JSON.stringify(patch) })
}

export function deleteEdge(treeId: string, edgeId: string): Promise<void> {
  return apiFetch(`/trees/${treeId}/edges/${edgeId}`, { method: 'DELETE' })
}

export interface CreatedInvite {
  id: string
  token: string
  role: Role
  /** A quiz link: whoever joins by it is asked who they are before the tree opens. */
  quiz: boolean
}

/**
 * Expiry and the join limit are the server's defaults: a week and ten joins.
 * `quiz` goes as a real boolean, which is all the server takes.
 */
export async function createInvite(treeId: string, role: Role, quiz = false): Promise<CreatedInvite> {
  const invite = await apiFetch<{ id: string; token: string; role: WireRole; quiz?: boolean }>(`/trees/${treeId}/invites`, {
    method: 'POST',
    body: JSON.stringify({ role: wireOf(role), quiz }),
  })
  // A server from before quiz links sends no flag, and made a plain link.
  return { id: invite.id, token: invite.token, role: roleFromWire(invite.role), quiz: invite.quiz ?? false }
}

/** A live link, as listed. Never its token: that is only shown to whoever made it. */
export interface InviteSummary {
  id: string
  role: Role
  expiresAt: string
  maxUses: number
  useCount: number
  createdBy: { userId: string; name: string | null } | null
  /** A quiz link, labelled as one in the list. */
  quiz: boolean
}

export async function listInvites(treeId: string): Promise<InviteSummary[]> {
  const { invites } = await apiFetch<{
    invites: (Omit<InviteSummary, 'role' | 'quiz'> & { role: WireRole; quiz?: boolean })[]
  }>(`/trees/${treeId}/invites`)
  // `quiz ?? false`: a server from before quiz links sends no field, and has only plain ones.
  return invites.map((i) => ({ ...i, role: roleFromWire(i.role), quiz: i.quiz ?? false }))
}

export function revokeInvite(treeId: string, inviteId: string): Promise<void> {
  return apiFetch(`/trees/${treeId}/invites/${inviteId}`, { method: 'DELETE' })
}

/** Someone with access to the tree, as an admin sees them. */
export interface MemberSummary {
  userId: string
  name: string | null
  /** Null for an account that signs in only by email. Its email is never sent in its place. */
  phoneLast4: string | null
  role: Role
  /** The person they marked as themselves ("This is me"), or null. Admins see it to spot a wrong box. */
  person: { id: string; name: string } | null
}

export async function listMembers(treeId: string): Promise<MemberSummary[]> {
  const { members } = await apiFetch<{ members: (Omit<MemberSummary, 'role'> & { role: WireRole })[] }>(
    `/trees/${treeId}/members`,
  )
  // `person ?? null`: a server from before marks sends no field at all.
  return members.map((m) => ({ ...m, role: roleFromWire(m.role), person: m.person ?? null }))
}

export function updateMemberRole(treeId: string, userId: string, role: Role): Promise<void> {
  return apiFetch(`/trees/${treeId}/members/${userId}`, { method: 'PATCH', body: JSON.stringify({ role: wireOf(role) }) })
}

/** Clears the person a member marked as themselves. An admin may only clear a mark, never set one. */
export function clearMemberMark(treeId: string, userId: string): Promise<void> {
  return apiFetch(`/trees/${treeId}/members/${userId}`, { method: 'PATCH', body: JSON.stringify({ personId: null }) })
}

/** Takes someone's access away. Passing your own id is leaving the tree. */
export function removeMember(treeId: string, userId: string): Promise<void> {
  return apiFetch(`/trees/${treeId}/members/${userId}`, { method: 'DELETE' })
}

/**
 * A one-time pass for opening this tree's socket. Asked for right before each
 * connect, so the access token stays in a header and out of the socket's URL.
 */
export async function createWsTicket(treeId: string): Promise<string> {
  const { ticket } = await apiFetch<{ ticket: string }>(`/trees/${treeId}/ws-ticket`, { method: 'POST' })
  return ticket
}

/** The tree joined, and whether the link used is a quiz link (for a member re-using one, too). */
export type JoinedTree = TreeSummary & { quiz: boolean }

export async function joinTree(token: string): Promise<JoinedTree> {
  const t = await apiFetch<{ id: string; name: string; role: WireRole; quiz?: boolean }>(`/trees/join/${token}`, {
    method: 'POST',
  })
  return { id: t.id, name: t.name, role: roleFromWire(t.role), updatedAt: new Date().toISOString(), quiz: t.quiz ?? false }
}
