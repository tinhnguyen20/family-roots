import type { FamilyBox } from './families'
import type { Viewport } from './types'

/**
 * Where the canvas has to stand for a family to be whole on screen.
 *
 * Whole means inside the canvas and under nothing that floats over it: the line
 * along the top (search, the hint), the bar and the note along the bottom, and
 * the zoom controls in the bottom-right corner.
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
 * How far out the canvas is left by a move the app makes on its own to show one
 * person or a layout: a search answered, a person centred, a layout fitted. A
 * pinch or the zoom buttons can go further out, but that was the user's choice;
 * a move made for them has to land where the names can be read.
 *
 * Framing a family is the exception, and does not use this: see NATURAL.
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
 * screen. There is no limit the other way, not even READABLE_ZOOM, because a
 * family cut off at the edge is the thing this exists to prevent: a couple over
 * three children is already wider than a phone at natural size, and a family
 * shown in part has to be panned round to find out who is in it.
 */
const NATURAL = 1

const zoomFor = (box: FamilyBox, room: Room) =>
  Math.min(NATURAL, room.width / Math.max(box.width, 1), room.height / Math.max(box.height, 1))

/**
 * Whether a box stands whole on the canvas and under nothing floating over it.
 * The box is in screen pixels from the canvas's top-left corner, as the DOM
 * measures it.
 *
 * Asked when the keyboard lands on a person: a box Tab reaches off the edge of
 * the canvas, or under the search line, the bar or the zoom controls, is a
 * focus nobody can see.
 */
export function standsInView(
  box: { left: number; top: number; right: number; bottom: number },
  canvas: { width: number; height: number },
  covered: Covered,
): boolean {
  if (box.left < 0 || box.right > canvas.width) return false
  if (box.top < covered.top || box.bottom > canvas.height - covered.bottom) return false
  const corner = covered.corner
  if (corner && box.right > canvas.width - corner.width && box.bottom > canvas.height - corner.height) return false
  return true
}

export function viewportShowing(
  box: FamilyBox,
  canvas: { width: number; height: number },
  covered: Covered,
): Viewport {
  // As much is kept off the left as off the right, so a family is always in
  // the middle of the canvas from side to side.
  const room = (side: number, bottom: number): Room => ({
    left: side + MARGIN,
    top: covered.top + MARGIN,
    // A canvas with no room left still has to answer with a zoom above zero.
    width: Math.max(1, canvas.width - 2 * side - 2 * MARGIN),
    height: Math.max(1, canvas.height - covered.top - bottom - 2 * MARGIN),
  })
  const centredIn = (space: Room): Viewport => {
    const zoom = zoomFor(box, space)
    return {
      x: space.left + (space.width - box.width * zoom) / 2 - box.x * zoom,
      y: space.top + (space.height - box.height * zoom) / 2 - box.y * zoom,
      zoom,
    }
  }

  const open = centredIn(room(0, covered.bottom))
  const corner = covered.corner
  if (!corner) return open
  const right = (box.x + box.width) * open.zoom + open.x
  const bottom = (box.y + box.height) * open.zoom + open.y
  if (right <= canvas.width - corner.width || bottom <= canvas.height - corner.height) return open

  // The zoom controls take a corner, not an edge, so there are two ways round
  // them: stand between them and as much again on the left, keeping the height,
  // or above them, keeping the width. Whichever shows the family larger.
  const between = room(corner.width, covered.bottom)
  const over = room(0, Math.max(covered.bottom, corner.height))
  return centredIn(zoomFor(box, over) > zoomFor(box, between) ? over : between)
}
