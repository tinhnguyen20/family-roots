import { CORNER_RADIUS } from './flowEdges'
import { NODE_H, NODE_W } from './types'

/**
 * From the parents down the gap between the two columns, then across into the
 * near side of the child. A line to the child's top, as everywhere else, would
 * run through the boxes stacked above them.
 *
 * `source` is where the line leaves the parents and `target` the top middle of
 * the child's box.
 */
export function stackedPath(sourceX: number, sourceY: number, targetX: number, targetY: number): string {
  const side = targetX < sourceX ? -1 : 1
  const edge = targetX - (side * NODE_W) / 2
  const middle = targetY + NODE_H / 2
  const r = Math.min(CORNER_RADIUS, Math.abs(edge - sourceX))
  return `M ${sourceX},${sourceY} V ${middle - r} Q ${sourceX},${middle} ${sourceX + side * r},${middle} H ${edge}`
}
