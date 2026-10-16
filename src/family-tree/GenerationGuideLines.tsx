import { ViewportPortal } from '@xyflow/react'
import type { GuideLine } from './generationGuides'

/**
 * A very wide span rather than true infinity: nobody's tree spans anywhere near this
 * many flow units wide, and an unbounded element has no size for the browser to lay
 * out or paint.
 */
const SPAN = 20000

/**
 * The generation grid, drawn in flow space via `ViewportPortal` so it pans and zooms
 * with the nodes — unlike the dot-grid backdrop (family-tree.css), which is plain CSS
 * on the outer wrapper and deliberately does not track the viewport.
 *
 * `ViewportPortal`'s content always lands as the *last* child of React Flow's viewport
 * (after edges and nodes — see @xyflow/react's `Viewport`), which paints it on top by
 * plain DOM order. `zIndex: -1` overrides that: nodes and edges each get an explicit
 * inline z-index of their own (0 unless selected/elevated), so a negative one here
 * reliably sinks the grid behind all of them regardless of DOM order — but only once
 * this element is positioned. `z-index` is a no-op on a `position: static` box (the
 * default), so `position: relative` has to come with it or the browser ignores it
 * outright rather than merely deprioritizing it.
 *
 * `pointer-events: none` throughout: a line is a reference to align to, never
 * something to click, drag, or that should steal a pane-drag from the canvas under it.
 */
export function GenerationGuideLines({ lines, visible }: { lines: GuideLine[]; visible: boolean }) {
  if (!visible || lines.length === 0) return null

  return (
    <ViewportPortal>
      <div style={{ pointerEvents: 'none', position: 'relative', zIndex: -1 }}>
        {lines.map((line) => (
          <div
            key={line.generation}
            style={{
              position: 'absolute',
              transform: `translate(${-SPAN / 2}px, ${line.y}px)`,
              width: SPAN,
              borderTop: '1.5px dashed #b8b8ae',
            }}
          >
            <span
              style={{
                position: 'absolute',
                left: SPAN / 2 - 40,
                top: -18,
                fontFamily: 'var(--ft-mono)',
                fontSize: 11,
                color: '#8a8a80',
              }}
            >
              {line.generation === 0 ? '0' : `+${line.generation}`}
            </span>
          </div>
        ))}
      </div>
    </ViewportPortal>
  )
}
