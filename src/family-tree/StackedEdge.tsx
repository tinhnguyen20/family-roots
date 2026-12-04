import { BaseEdge, type EdgeProps } from '@xyflow/react'
import { stackedPath } from './stackedPath'

/** A child's line while the family view stacks the children (./familyView). */
export function StackedEdge({ id, sourceX, sourceY, targetX, targetY, style }: EdgeProps) {
  return <BaseEdge id={id} path={stackedPath(sourceX, sourceY, targetX, targetY)} style={style} />
}
