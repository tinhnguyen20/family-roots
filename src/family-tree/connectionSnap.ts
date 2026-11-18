import { isLoweredUnion, type Junction } from './anchors'
import { NODE_H, NODE_W, type RelationEdge } from './types'

/**
 * Where a dragged person would have to stand for the lines they are drawn with to
 * run straight — and a pull onto that spot once they are close to it.
 *
 * Only lines ./flowEdges actually draws count, in the shape it draws them:
 *
 *   - A descent line runs bottom handle → top handle as a smoothstep, so it is a
 *     straight vertical exactly when its two ends share a centre x. Its ends are a
 *     lone parent and their child, or a couple's marker and one of their children.
 *   - A couple's line runs side to side through their marker, so it is level exactly
 *     when the two of them share a centre y — unless the marker has dropped a level
 *     (see ./anchors' isLoweredUnion), when the line is an elbow either way and
 *     there is nothing to level.
 *
 * The marker is never read off the canvas: it sits midway between its two members
 * (see ./flowNodes' junctionPosition), so its x is worked out from theirs. That keeps
 * this right when the person being dragged is one of those members and their marker
 * has not caught up with them yet.
 */

/** The box a node takes up, as much of it as this module needs. */
export interface Box {
  id: string
  position: { x: number; y: number }
  width?: number
  height?: number
  measured?: { width?: number; height?: number }
}

const widthOf = (box: Box) => box.measured?.width ?? box.width ?? NODE_W
const heightOf = (box: Box) => box.measured?.height ?? box.height ?? NODE_H

/**
 * `position` (a top-left) pulled so the dragged person's lines run straight, axis by
 * axis: each one moves to the nearest spot within `threshold` of the centre, and
 * stays put when none is that close.
 *
 * `extraCentreYs` are further rows to snap onto — the generation grid's lines — so a
 * partner's row and a grid line compete on distance instead of one overriding the
 * other.
 */
export function snapToConnections(
  id: string,
  position: { x: number; y: number },
  boxes: Box[],
  relationEdges: RelationEdge[],
  junctions: Junction[],
  threshold: number,
  extraCentreYs: number[] = [],
): { x: number; y: number } {
  const byId = new Map(boxes.map((b) => [b.id, b]))
  const self = byId.get(id)
  const width = self ? widthOf(self) : NODE_W
  const height = self ? heightOf(self) : NODE_H

  const centreX = (other: string) => {
    const box = byId.get(other)
    return box ? box.position.x + widthOf(box) / 2 : undefined
  }
  const centreY = (other: string) => {
    const box = byId.get(other)
    return box ? box.position.y + heightOf(box) / 2 : undefined
  }

  const xs: (number | undefined)[] = []
  const ys: (number | undefined)[] = [...extraCentreYs]

  const markerOfChild = new Map<string, Junction>()
  for (const junction of junctions) {
    for (const child of junction.children) markerOfChild.set(child, junction)
  }
  const markerOfPair = new Map(junctions.map((j) => [pairKey(j.members[0], j.members[1]), j]))

  for (const edge of relationEdges) {
    if (edge.kind === 'union') {
      if (edge.from !== id && edge.to !== id) continue
      const partner = edge.from === id ? edge.to : edge.from
      const marker = markerOfPair.get(pairKey(edge.from, edge.to))
      if (marker && isLoweredUnion(marker, junctions)) continue
      ys.push(centreY(partner))
      continue
    }

    // A parent line folded into a couple's marker is not drawn from the parent, so
    // it is the marker's line that wants straightening — handled below.
    const marker = markerOfChild.get(edge.to)
    if (marker && marker.members.includes(edge.from)) continue

    if (edge.from === id) xs.push(centreX(edge.to))
    else if (edge.to === id) xs.push(centreX(edge.from))
  }

  for (const junction of junctions) {
    const [a, b] = junction.members
    if (junction.children.includes(id)) {
      // Hanging from a couple's marker: stand under the middle of the two of them.
      const ax = centreX(a)
      const bx = centreX(b)
      if (ax !== undefined && bx !== undefined) xs.push((ax + bx) / 2)
    } else if (a === id || b === id) {
      // Half of the couple: the marker moves half as far as this person does, so the
      // spot that puts it over a child is the child's x mirrored through the partner's.
      const partnerX = centreX(a === id ? b : a)
      if (partnerX === undefined) continue
      for (const child of junction.children) {
        const childX = centreX(child)
        if (childX !== undefined) xs.push(2 * childX - partnerX)
      }
    }
  }

  return {
    x: nearestWithin(position.x + width / 2, xs, threshold) - width / 2,
    y: nearestWithin(position.y + height / 2, ys, threshold) - height / 2,
  }
}

/** `value` moved onto the nearest target within `threshold`, or left alone. */
export function nearestWithin(value: number, targets: (number | undefined)[], threshold: number): number {
  let best = value
  let bestDistance = Infinity
  for (const target of targets) {
    if (target === undefined) continue
    const distance = Math.abs(target - value)
    if (distance <= threshold && distance < bestDistance) {
      best = target
      bestDistance = distance
    }
  }
  return best
}

const pairKey = (a: string, b: string) => (a <= b ? `${a}|${b}` : `${b}|${a}`)
