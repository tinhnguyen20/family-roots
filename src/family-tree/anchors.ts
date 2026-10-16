import type { FamilyGraph } from './familyGraph'
import type { UnionKind } from './relations'

/**
 * Sibling groups: who a set of children hang off, as one point rather than two parents.
 *
 * Children do not hang off their parents directly. Every sibling group hangs off a
 * shared anchor, and both readers of this module depend on that for their own reason:
 *
 *  - ./layout gives the anchor a rank of its own between the parents and the children,
 *    which is what puts a couple on one row with their children a row below, and it
 *    stands the people who share an anchor side by side, with the children's strips
 *    underneath them.
 *  - ./flowNodes draws the anchor: a marker on the line between the parents, with one
 *    trunk dropping from it to the children. Two parents used to mean two orthogonal
 *    edges with near-identical vertical runs, laid over each other and unreadable.
 *
 * A group is anchored on its union when the parents have one recorded, and on the
 * parent set itself when they do not, so co-parents who were never marked as a couple
 * still draw as one. A couple with no children gets an empty anchor for the same
 * reason: without one, nothing ties them together and the layout is free to stand
 * strangers between them.
 */

export interface Anchor {
  members: string[]
  children: string[]
}

export function anchorsOf(graph: FamilyGraph): Map<string, Anchor> {
  const anchors = new Map<string, Anchor>()

  for (const person of graph.people()) {
    const parents = graph.parentsOf(person.id)
    if (parents.length === 0) continue

    const union = graph.unionOfChild(person.id)
    const key = union ? `union:${union.id}` : `parents:${[...parents].sort().join('+')}`

    const existing = anchors.get(key)
    if (existing) existing.children.push(person.id)
    else anchors.set(key, { members: union ? [...union.members] : parents, children: [person.id] })
  }

  for (const union of graph.allUnions()) {
    const key = `union:${union.id}`
    if (!anchors.has(key)) anchors.set(key, { members: [...union.members], children: [] })
  }
  return anchors
}

/**
 * An anchor the canvas can draw: a marker between two people, and the children that
 * drop out of it.
 *
 * Ids are prefixed so a junction can never collide with a person's — React Flow keeps
 * a node's identity by id, and the click handlers tell people from junctions by type.
 */
export const JUNCTION_PREFIX = 'j:'

export interface Junction {
  id: string
  /** Id-sorted, matching Union.members, so the pair has one spelling. */
  members: [string, string]
  children: string[]
  /** Absent when the pair has no recorded union: a neutral marker, not a heart. */
  unionKind?: UnionKind
}

/**
 * The anchors worth a marker: exactly those with two recorded parents.
 *
 * A single recorded parent is skipped — there is no space between one person to put a
 * marker in, so those children keep a line straight from the parent.
 */
export function junctionsOf(graph: FamilyGraph): Junction[] {
  const kinds = new Map(graph.allUnions().map((union) => [union.id, union.kind]))
  const junctions: Junction[] = []

  for (const [key, anchor] of anchorsOf(graph)) {
    // MAX_RECORDED_PARENTS caps this at two, but an anchor built from a snapshot
    // mid-edit could carry more; the first two id-sorted are the pair we draw.
    const members = [...anchor.members].sort()
    if (members.length < 2) continue

    // A member the snapshot has no box for would leave the marker floating.
    if (members.some((id) => !graph.person(id))) continue

    const unionId = key.startsWith('union:') ? key.slice('union:'.length) : null
    const unionKind = unionId ? kinds.get(unionId) : undefined

    junctions.push({
      id: `${JUNCTION_PREFIX}${key}`,
      members: [members[0], members[1]],
      children: [...anchor.children],
      ...(unionKind ? { unionKind } : {}),
    })
  }

  return junctions
}

/** The shape `isLoweredUnion` needs — satisfied by both a `Junction` and a junction node's data. */
type UnionLike = { members: [string, string]; unionKind?: UnionKind }

/**
 * Whether this marriage's marker should sit on the row line, or drop below it.
 *
 * A marriage drawn on the row reads fine for a couple who only ever married each
 * other. Once either partner has another recorded marriage too, the row would
 * carry two (or more) heart markers with lines running end to end through the same
 * people — indistinguishable from one long line connecting three people rather than
 * two separate couples. So every marriage belonging to someone with more than one
 * drops to a level of its own instead, whether or not the other partner happens to
 * be sitting right next to them in the row.
 *
 * A co-parent marker (no `unionKind`) carries none of that ambiguity — it is not a
 * marriage line — so it never drops, regardless of how many marriages either parent has.
 */
export function isLoweredUnion(junction: UnionLike, allJunctions: UnionLike[]): boolean {
  if (!junction.unionKind) return false

  const marriageCountOf = (id: string) =>
    allJunctions.filter((j) => j.unionKind !== undefined && j.members.includes(id)).length

  return marriageCountOf(junction.members[0]) > 1 || marriageCountOf(junction.members[1]) > 1
}
