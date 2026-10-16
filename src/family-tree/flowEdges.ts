import type { BuiltInEdge } from '@xyflow/react'
import { isLoweredUnion, type Junction } from './anchors'
import { UNION_KINDS } from './relations'
import type { RelationEdge } from './types'

/**
 * What React Flow draws, from what the Tree records.
 *
 * Edge ids are the real relationship ids, so React Flow keeps an edge's identity when
 * the list reorders. Two shapes are synthesized, and both stay derivable from the
 * relationship they came out of:
 *
 *   <union id>:a / :b   the two halves of a couple's line, either side of their marker
 *   <junction id>-><child id>   the children's line, which belongs to no single edge
 *
 * The collapse is the point. A child of two parents used to be two orthogonal edges
 * with near-identical vertical runs, drawn over each other; now it is one line from
 * the marker between the parents, so which line means what is legible again. What a
 * union looks like still comes off the registry in ./relations.
 */

const STROKE = '#2b2b2b'
const STROKE_WIDTH = 2

/**
 * How hard a corner the wiring turns.
 *
 * Every box on this canvas carries a deliberately wobbly radius, and square corners
 * on the lines between them read as a different drawing laid over the first. Matched
 * to `.ft-node`'s radius rather than picked: the two should look like one hand.
 */
export const CORNER_RADIUS = 10

/** A parent→child line, wherever it starts: off a marker, or off the parent itself. */
const descentLine = {
  sourceHandle: 'bottom',
  targetHandle: 'top',
  type: 'smoothstep',
  pathOptions: { borderRadius: CORNER_RADIUS },
  style: { stroke: STROKE, strokeWidth: STROKE_WIDTH },
} as const

const pairKey = (a: string, b: string) => (a <= b ? `${a}|${b}` : `${b}|${a}`)

/** Where a person's box starts, for deciding which of them is on the left. */
export type PersonX = { id: string; x: number }

export function toFlowEdges(
  relationEdges: RelationEdge[],
  junctions: Junction[],
  people: PersonX[] = [],
): BuiltInEdge[] {
  const xOf = new Map(people.map((p) => [p.id, p.x]))

  /**
   * The couple in the order they stand, not the order the edge names them.
   *
   * A union is undirected, and the pair can end up either way round — a partner
   * placed on the other side, or someone dragged past their partner. Wiring the
   * line to `from`'s right handle regardless would then run it backwards through
   * both boxes, so the person further left is the one whose right side is used.
   */
  const asDrawn = (a: string, b: string): [string, string] =>
    (xOf.get(b) ?? 0) < (xOf.get(a) ?? 0) ? [b, a] : [a, b]

  const markerOfPair = new Map<string, Junction>()
  const markerOfChild = new Map<string, Junction>()
  for (const junction of junctions) {
    markerOfPair.set(pairKey(junction.members[0], junction.members[1]), junction)
    for (const childId of junction.children) markerOfChild.set(childId, junction)
  }

  const edges: BuiltInEdge[] = []

  for (const e of relationEdges) {
    if (e.kind === 'union') {
      const union = UNION_KINDS[e.unionKind]
      const style = {
        stroke: STROKE,
        strokeWidth: STROKE_WIDTH,
        strokeDasharray: union.dash || undefined,
      }
      const marker = markerOfPair.get(pairKey(e.from, e.to))
      const [left, right] = asDrawn(e.from, e.to)

      // No marker means a member the snapshot does not carry: draw the couple whole
      // rather than not at all.
      if (!marker) {
        edges.push({
          id: e.id,
          source: left,
          target: right,
          sourceHandle: 'right',
          targetHandle: 'left',
          type: 'straight',
          style,
        })
        continue
      }

      // Left to right across the marker, which is where the marker sits — unless
      // either partner has another marriage recorded too, in which case the marker
      // has dropped a level (see ./anchors' isLoweredUnion) and the lines route as
      // an elbow to match, the same shape a descent line uses. `LOWERED_OFFSET` in
      // ./flowNodes is what keeps this step from folding back on itself.
      const lowered = isLoweredUnion(marker, junctions)
      const legOut = lowered
        ? { sourceHandle: 'bottom', targetHandle: 'top', type: 'smoothstep' as const, pathOptions: { borderRadius: CORNER_RADIUS } }
        : { sourceHandle: 'right', targetHandle: 'left', type: 'straight' as const }
      const legIn = lowered
        ? { sourceHandle: 'top', targetHandle: 'bottom', type: 'smoothstep' as const, pathOptions: { borderRadius: CORNER_RADIUS } }
        : { sourceHandle: 'right', targetHandle: 'left', type: 'straight' as const }

      edges.push(
        { id: `${e.id}:a`, source: left, target: marker.id, ...legOut, style },
        { id: `${e.id}:b`, source: marker.id, target: right, ...legIn, style },
      )
      continue
    }

    // This parent's line is the marker's, and the marker draws one for the whole
    // sibling group below. A parent outside the pair — a third recorded parent —
    // still needs its own.
    const marker = markerOfChild.get(e.to)
    if (marker && marker.members.includes(e.from)) continue

    edges.push({ ...descentLine, id: e.id, source: e.from, target: e.to })
  }

  for (const junction of junctions) {
    for (const childId of junction.children) {
      edges.push({
        ...descentLine,
        id: `${junction.id}->${childId}`,
        source: junction.id,
        target: childId,
      })
    }
  }

  return edges
}

/** The class a line outside the highlight carries; the stylesheet fades it. */
const DIMMED = 'ft-edge--dimmed'

/**
 * Fade the lines that run outside a highlight, leaving the rest alone.
 *
 * Separate from toFlowEdges on purpose: which lines exist and where they attach
 * is decided by the relationships, and a highlight is one viewer's reading laid
 * over the result. So this takes built edges and only adds a class — and the
 * memo above it can rebuild on a click without the edge-building rules running
 * again.
 *
 * A line stays lit only when both of its ends are. Half the ends are markers
 * rather than people, so a marker is read through the couple it sits between:
 * lit when both of them are, which is the same rule the marker itself follows.
 * `null` means no highlight at all, and nothing is touched.
 */
export function withEdgeHighlight(
  edges: BuiltInEdge[],
  junctions: Junction[],
  highlighted: Set<string> | null,
): BuiltInEdge[] {
  if (!highlighted) return edges

  const membersOf = new Map(junctions.map((j) => [j.id, j.members]))
  const isLit = (endpoint: string) => {
    const members = membersOf.get(endpoint)
    return members ? members.every((id) => highlighted.has(id)) : highlighted.has(endpoint)
  }

  return edges.map((edge) =>
    isLit(edge.source) && isLit(edge.target) ? edge : { ...edge, className: DIMMED },
  )
}
