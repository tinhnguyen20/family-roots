import { Handle, Position, type NodeProps } from '@xyflow/react'
import type { UnionKind } from './relations'
import { JUNCTION_SIZE } from './types'

/**
 * The marker between two parents, and where their children's line starts.
 *
 * It is not a person and never reaches the Tree: the canvas derives one per sibling
 * group (see ./anchors) so two parents produce one trunk down to their children
 * instead of two orthogonal edges laid over each other.
 *
 * Drawn as an outline rather than a filled glyph, and transparent inside: the paper
 * and its dot grid read straight through it, the way everything else on this canvas
 * is ink on paper rather than a block of colour. A font glyph could not be trusted
 * for this — ♥ arrives as a filled shape, and several platforms substitute a colour
 * emoji for it — so the mark is a path this file owns.
 */
export interface JunctionFlowData extends Record<string, unknown> {
  /** Id-sorted pair this sits between. Its position is derived from their boxes. */
  members: [string, string]
  /** Absent for co-parents with no recorded union: a neutral marker, not a heart. */
  unionKind?: UnionKind
  /** What the pair is, for anyone hovering or reading the canvas with a screen reader. */
  title: string
  /** Outside the highlight over the canvas, because one of the pair is. */
  dimmed: boolean
}

/**
 * Both marks are drawn on the same 24×24 box with the same stroke, so a couple and a
 * pair of co-parents read as two words in one hand rather than two typefaces.
 */
const HEART =
  'M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8l1.1 1L12 21.2l7.8-7.7 1-1a5.5 5.5 0 0 0 0-7.9z'

/** Co-parents with no recorded union: the same hand, saying less. */
const DIAMOND = 'M12 3.5 20.5 12 12 20.5 3.5 12z'

export function UnionJunctionNode({ data }: NodeProps & { data: JunctionFlowData }) {
  const { unionKind, title, dimmed } = data
  const modifier = unionKind ? `ft-junction--${unionKind}` : 'ft-junction--coparents'

  return (
    <div
      className={`ft-junction ${modifier}${dimmed ? ' ft-junction--dimmed' : ''}`}
      style={{ width: JUNCTION_SIZE, height: JUNCTION_SIZE }}
      title={title}
      aria-label={title}
      role="img"
    >
      {/* Both a source and a target each side: a union edge's direction is arbitrary,
          so whichever member the edge names, one of these is the end it needs. */}
      <Handle type="source" position={Position.Left} id="left" className="ft-handle" />
      <Handle type="target" position={Position.Left} id="left" className="ft-handle" />
      <Handle type="source" position={Position.Right} id="right" className="ft-handle" />
      <Handle type="target" position={Position.Right} id="right" className="ft-handle" />
      <Handle type="source" position={Position.Bottom} id="bottom" className="ft-handle" />
      {/* Only a marker that has dropped below its row (./flowNodes, for a remarried
          partner) is reached from above: the curve from each partner lands here. */}
      <Handle type="source" position={Position.Top} id="top" className="ft-handle" />
      <Handle type="target" position={Position.Top} id="top" className="ft-handle" />

      <svg className="ft-junction-glyph" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
        <path
          d={unionKind ? HEART : DIAMOND}
          fill="none"
          stroke="currentColor"
          strokeWidth={2.4}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </div>
  )
}
