import { apiFetch } from '../auth/api'
import { roleFromWire, wireOf, type Role, type WireRole } from './permissions'
import { normalizePerson, type RawPerson } from './person'
import { normalizeEdge, type NewEdge, type UnionPatch } from './relations'
import type { EdgeKind, PersonNode, RelationEdge } from './types'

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
  phone?: string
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
  }>(`/trees/${treeId}`)
  return {
    id: t.id,
    name: t.name,
    nodes: t.persons.map(toPersonNode),
    edges: t.edges.map(toRelationEdge),
    myRole: roleFromWire(t.myRole),
    members: t.members,
  }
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

export async function createInvite(
  treeId: string,
  role: Role,
  expiresInDays?: number,
): Promise<{ token: string; role: Role }> {
  const invite = await apiFetch<{ token: string; role: WireRole }>(`/trees/${treeId}/invites`, {
    method: 'POST',
    body: JSON.stringify({ role: wireOf(role), expiresInDays }),
  })
  return { token: invite.token, role: roleFromWire(invite.role) }
}

export async function joinTree(token: string): Promise<TreeSummary> {
  const t = await apiFetch<{ id: string; name: string; role: WireRole }>(`/trees/join/${token}`, { method: 'POST' })
  return { id: t.id, name: t.name, role: roleFromWire(t.role), updatedAt: new Date().toISOString() }
}
