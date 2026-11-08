import type { FamilyBox } from './families'
import type { Viewport } from './types'

/**
 * Where the canvas has to stand for a family to be whole on screen, or as much
 * of it as can be shown at a size its names can be read.
 *
 * Whole means inside the canvas and under nothing that floats over it: the line
 * along the top (search, the hint, the highlight toolbar), the bar and the note
 * along the bottom, and the zoom controls in the bottom-right corner.
 *
 * Plain arithmetic. The editor measures what is covering the canvas, because
 * only the DOM knows; this file is told, and answers with a viewport.
 */

/** How much of the canvas something floating over it takes, in screen pixels. */
export interface Covered {
  /** The whole width, down from the top edge. */
  top: number
  /** The whole width, up from the bottom edge. */
  bottom: number
  /** The zoom controls: in from the right edge and up from the bottom one. */
  corner: { width: number; height: number } | null
}

interface Room {
  left: number
  top: number
  width: number
  height: number
}

/**
 * How far out the canvas is left by any move the app makes on its own: a search
 * answered, a person centred, a family framed, a layout fitted. A pinch or the
 * zoom buttons can go further out, but that was the user's choice; a move made
 * for them has to land where the names can be read.
 *
 * The node's text is designed at this size and no smaller. A long name is
 * already shrunk toward 9px to fit its box, and the dates are 9px to begin
 * with, so any zoom below this puts some of a node under 9px.
 */
export const READABLE_ZOOM = 1

/**
 * Paper kept between a family and whatever bounds it. The ring round a selected
 * person stands 6px outside their box, and a box flush against the bar reads as
 * tucked under it.
 */
const MARGIN = 14

/**
 * Never in past the family's natural size: two boxes are not made to fill the
 * screen. The limit the other way is READABLE_ZOOM: a family too big to show
 * whole at that size is shown in part rather than whole and too small to read.
 * Panning reaches the rest; nothing reaches a name drawn 5px tall.
 *
 * The two are the same number today, so every family is framed at exactly its
 * natural size and the fitting below only decides where it stands. They are
 * kept apart because they answer different questions, and READABLE_ZOOM is the
 * one that may yet be tuned.
 */
const NATURAL = 1

const zoomFor = (box: FamilyBox, room: Room) =>
  Math.min(NATURAL, room.width / Math.max(box.width, 1), room.height / Math.max(box.height, 1))

export function viewportShowing(
  box: FamilyBox,
  canvas: { width: number; height: number },
  covered: Covered,
): Viewport {
  const room = (right: number, bottom: number): Room => ({
    left: MARGIN,
    top: covered.top + MARGIN,
    // A canvas with no room left still has to answer with a zoom above zero.
    width: Math.max(1, canvas.width - right - 2 * MARGIN),
    height: Math.max(1, canvas.height - covered.top - bottom - 2 * MARGIN),
  })

  // The zoom controls take a corner, not an edge, so there are two ways round
  // them: stand beside them and keep the height, or above them and keep the
  // width. Whichever would show the family larger, which once the zoom is held
  // at READABLE_ZOOM is whichever shows more of it. A wide row of children
  // wants the width; a couple over one child wants the height.
  const beside = room(covered.corner?.width ?? 0, covered.bottom)
  const over = room(0, Math.max(covered.bottom, covered.corner?.height ?? 0))
  const chosen = zoomFor(box, over) > zoomFor(box, beside) ? over : beside

  const zoom = Math.max(READABLE_ZOOM, zoomFor(box, chosen))
  // In the middle of the room both ways while it fits. Too wide, its middle
  // stays in the middle, which is where the parents stand over their children.
  // Too tall, the top is kept: the parents' row, over as many children as fit,
  // rather than the middle of the gap between the two.
  const spareHeight = chosen.height - box.height * zoom
  return {
    x: chosen.left + (chosen.width - box.width * zoom) / 2 - box.x * zoom,
    y: chosen.top + Math.max(0, spareHeight) / 2 - box.y * zoom,
    zoom,
  }
}
