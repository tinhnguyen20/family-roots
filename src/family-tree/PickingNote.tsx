import type { PickedRelative } from './candidacy'
import { pressable } from './pressable'

/**
 * The note in the corner of the canvas, while a relative is being chosen from
 * the people already in the tree.
 *
 * It takes the hint's slot, and the highlight toolbar's place, for as long as
 * the choosing lasts: the canvas has stopped meaning what it usually means — a
 * click on a person records them instead of opening them — and this is the one
 * place that says so. It also carries the way out, and the reason whenever a
 * click recorded nothing, so a refusal is never silent.
 *
 * Props are values. ./candidacy decides who may be picked and words the
 * refusal; this file only has to draw it.
 */
export interface PickingNoteProps {
  /** Whose relative is being chosen, as they are to be named in a sentence. */
  personName: string
  relative: PickedRelative
  /** Why the last pick recorded nothing, or null when there is nothing to say. */
  refusal: string | null
  onCancel: () => void
  /** A finger taps and a mouse clicks, and the note says whichever is true. */
  touch?: boolean
  /**
   * Where it is standing. In the corner of the canvas it is the hint note, laid
   * over the paper; in the mobile sheet it leads the search box.
   */
  placement?: 'canvas' | 'sheet'
}

export function PickingNote({
  personName,
  relative,
  refusal,
  onCancel,
  touch = false,
  placement = 'canvas',
}: PickingNoteProps) {
  const frame = placement === 'canvas' ? 'ft-hint ft-picking' : 'ft-hint ft-picking ft-picking--sheet'

  return (
    // The canvas is underneath: a pointerdown that reaches it starts a pan, and
    // React Flow reads the gesture as a drag of the background.
    <div className={frame} data-picking={relative} onPointerDown={(e) => e.stopPropagation()}>
      <div className="ft-picking-words">
        <div className="ft-picking-title">
          choosing {personName}’s {relative}
        </div>
        <div>{touch ? 'tap' : 'click'} a person, or search for them</div>
        {refusal && (
          <div className="ft-picking-refusal" role="alert">
            {refusal}
          </div>
        )}
      </div>
      <div className="ft-picking-cancel" {...pressable(onCancel)}>
        ✕ cancel
      </div>
    </div>
  )
}
