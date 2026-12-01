import type * as Y from 'yjs'
import type { Person, Prisma, RelationEdge as EdgeRow } from '../generated/prisma/client.js'
import type { EdgePatch, PersonNode, RelationEdge } from '../ws/types.js'

/**
 * A TreeEvent is the single spelling of a mutation to a Tree.
 *
 * It is written to the EventLog (the WAL) and projected two ways:
 *   applyToDoc — into the live Y.Doc, so connected clients see it now
 *   applyToDb  — into Postgres, by the background materializer
 *
 * Both projections live here so a new event kind is one variant plus two
 * exhaustively-checked cases, instead of a ripple across four files.
 */
export type PersonPatch = Partial<Omit<PersonNode, 'id'>>

export type TreeEvent =
  | { kind: 'PERSON_CREATE'; person: PersonNode }
  | { kind: 'PERSON_UPDATE'; personId: string; patch: PersonPatch }
  | { kind: 'PERSON_DELETE'; personId: string }
  | { kind: 'EDGE_CREATE'; edge: RelationEdge }
  | { kind: 'EDGE_UPDATE'; edgeId: string; patch: EdgePatch }
  | { kind: 'EDGE_DELETE'; edgeId: string }
  | { kind: 'TREE_RENAME'; name: string }
  | { kind: 'PERSON_POSITIONS_UPDATE'; positions: Record<string, { x: number; y: number }> }

export type TreeEventKind = TreeEvent['kind']

// 'spouse' is what a client bundle from before unions still sends, and what
// pending WAL rows from that client say.
const EDGE_KIND_TO_DB = { union: 'UNION', spouse: 'UNION', parent: 'PARENT' } as const
const EDGE_KIND_FROM_DB = { UNION: 'union', SPOUSE: 'union', PARENT: 'parent' } as const

/** The kind a union backfilled from a spouse edge gets. The only one named here. */
const LEGACY_UNION_KIND = 'marriage'

type DbEdgeKind = keyof typeof EDGE_KIND_FROM_DB

/** The one mapping from a Postgres row to the doc's spelling of an edge. */
export function edgeFromDb(row: {
  id: string
  fromId: string
  toId: string
  kind: string
  unionKind?: string | null
  since?: string | null
  until?: string | null
}): RelationEdge {
  const kind = EDGE_KIND_FROM_DB[row.kind as DbEdgeKind] ?? 'union'
  return {
    id: row.id,
    from: row.fromId,
    to: row.toId,
    kind,
    ...(kind === 'union' ? { unionKind: row.unionKind ?? LEGACY_UNION_KIND } : {}),
    ...(row.since ? { since: row.since } : {}),
    ...(row.until ? { until: row.until } : {}),
  }
}

function assertNever(event: never): never {
  throw new Error(`Unhandled TreeEvent: ${JSON.stringify(event)}`)
}

// ── Projection 1: the live Y.Doc ──────────────────────────────────

export function applyToDoc(doc: Y.Doc, event: TreeEvent): void {
  doc.transact(() => {
    const persons = doc.getMap<PersonNode>('persons')
    const edges = doc.getMap<RelationEdge>('edges')
    const meta = doc.getMap<string>('meta')

    switch (event.kind) {
      case 'PERSON_CREATE':
        persons.set(event.person.id, event.person)
        break
      case 'PERSON_UPDATE': {
        // Merge against the doc, which is the authority for connected clients.
        // An update for a person the doc has never seen is dropped rather than
        // written as a partial, which would blank the other fields for everyone.
        const current = persons.get(event.personId)
        if (current) persons.set(event.personId, { ...current, ...event.patch })
        break
      }
      case 'PERSON_DELETE':
        persons.delete(event.personId)
        break
      case 'EDGE_CREATE':
        edges.set(event.edge.id, event.edge)
        break
      case 'EDGE_UPDATE': {
        // Merged against the doc, for the same reason PERSON_UPDATE is: a patch
        // for an edge the doc never saw would otherwise land as a partial and
        // blank the endpoints for everyone.
        const current = edges.get(event.edgeId)
        if (current) edges.set(event.edgeId, { ...current, ...event.patch })
        break
      }
      case 'EDGE_DELETE':
        edges.delete(event.edgeId)
        break
      case 'TREE_RENAME':
        meta.set('name', event.name)
        break
      case 'PERSON_POSITIONS_UPDATE': {
        // One transaction for the whole batch, so an auto-layout of N nodes is
        // one broadcast to connected clients instead of N.
        for (const [personId, pos] of Object.entries(event.positions)) {
          const current = persons.get(personId)
          if (current) persons.set(personId, { ...current, ...pos })
        }
        break
      }
      default:
        assertNever(event)
    }
  })
}

// ── Projection 2: Postgres ────────────────────────────────────────

/**
 * What a delete took out of Postgres, as the rows stood just before it: the person and
 * the edges their delete cascaded to, or the one edge. Kept on the event's EventLog row,
 * so a restore needs only the delete, not the create and every update before it.
 */
export interface DeletedRows {
  person?: Person
  edges: EdgeRow[]
}

/**
 * Projects one event into Postgres. Resolves to what a PERSON_DELETE or EDGE_DELETE
 * removed, read in the same transaction just before the delete, so it is the state
 * every earlier event for the tree left behind. Null for every other kind, and for a
 * delete that found nothing to remove.
 */
export async function applyToDb(
  tx: Prisma.TransactionClient,
  treeId: string,
  event: TreeEvent,
): Promise<DeletedRows | null> {
  switch (event.kind) {
    case 'PERSON_CREATE':
      await tx.person.upsert({
        where: { id: event.person.id },
        update: {},
        create: { ...event.person, treeId },
      })
      break
    case 'PERSON_UPDATE':
      await tx.person.updateMany({ where: { id: event.personId, treeId }, data: event.patch })
      break
    case 'PERSON_DELETE': {
      const person = await tx.person.findFirst({ where: { id: event.personId, treeId } })
      if (!person) return null
      // Both directions: the foreign keys cascade from either end.
      const edges = await tx.relationEdge.findMany({
        where: { treeId, OR: [{ fromId: person.id }, { toId: person.id }] },
        orderBy: { id: 'asc' },
      })
      await tx.person.deleteMany({ where: { id: event.personId, treeId } })
      return { person, edges }
    }
    case 'EDGE_CREATE':
      await tx.relationEdge.upsert({
        where: { id: event.edge.id },
        update: {},
        create: {
          id: event.edge.id,
          treeId,
          fromId: event.edge.from,
          toId: event.edge.to,
          kind: EDGE_KIND_TO_DB[event.edge.kind],
          unionKind: event.edge.unionKind ?? null,
          since: event.edge.since ?? null,
          until: event.edge.until ?? null,
        },
      })
      break
    case 'EDGE_UPDATE':
      await tx.relationEdge.updateMany({ where: { id: event.edgeId, treeId }, data: event.patch })
      break
    case 'EDGE_DELETE': {
      const edge = await tx.relationEdge.findFirst({ where: { id: event.edgeId, treeId } })
      if (!edge) return null
      await tx.relationEdge.deleteMany({ where: { id: event.edgeId, treeId } })
      return { edges: [edge] }
    }
    case 'TREE_RENAME':
      await tx.familyTree.update({ where: { id: treeId }, data: { name: event.name } })
      break
    case 'PERSON_POSITIONS_UPDATE':
      // updateMany no-ops for a person that no longer exists, so no existence
      // check is needed here the way applyToDoc's manual merge needs one.
      for (const [personId, pos] of Object.entries(event.positions)) {
        await tx.person.updateMany({ where: { id: personId, treeId }, data: pos })
      }
      break
    default:
      assertNever(event)
  }
  return null
}

// ── Reading events back off the WAL ───────────────────────────────

/**
 * EventLog rows written before TreeEvent existed stored PERSON_CREATE and
 * EDGE_CREATE flat (personId/name/... and edgeId/fromId/toId/edgeKind).
 * Accept both shapes so events already queued keep materializing.
 * Remove once no PENDING or FAILED rows predate this module.
 */
export function parseStoredEvent(payload: unknown): TreeEvent {
  const p = payload as Record<string, unknown>

  if (p.kind === 'PERSON_CREATE' && p.person === undefined) {
    return {
      kind: 'PERSON_CREATE',
      person: {
        id: p.personId as string,
        name: p.name as string,
        // Rows from before the column existed carry no nicknames; none is right.
        nicknames: (p.nicknames as string[] | undefined) ?? [],
        birth: p.birth as string,
        death: p.death as string,
        notes: p.notes as string,
        photoUrl: p.photoUrl as string,
        // Rows from before the column existed carry no sex; unrecorded is right.
        sex: (p.sex as string | undefined) ?? '',
        x: p.x as number,
        y: p.y as number,
      },
    }
  }

  if (p.kind === 'EDGE_CREATE' && p.edge === undefined) {
    return {
      kind: 'EDGE_CREATE',
      edge: edgeFromDb({
        id: p.edgeId as string,
        fromId: p.fromId as string,
        toId: p.toId as string,
        kind: p.edgeKind as string,
      }),
    }
  }

  // A row queued by a client from before unions spells a union 'spouse' and
  // carries no kind. Both projections expect the current spelling.
  if (p.kind === 'EDGE_CREATE') {
    const edge = p.edge as RelationEdge
    if (edge.kind !== 'parent') {
      return {
        kind: 'EDGE_CREATE',
        edge: { ...edge, kind: 'union', unionKind: edge.unionKind ?? LEGACY_UNION_KIND },
      }
    }
  }

  return payload as TreeEvent
}
