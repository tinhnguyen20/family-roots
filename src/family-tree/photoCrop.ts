/**
 * The crop's arithmetic (docs/specs/person-photos.md, "The crop" and "What the
 * browser sends"), apart from anything that draws it.
 *
 * Zoom is measured the way the crop shows it: 1 is the picture scaled so the
 * square frame is just covered by its shorter side, and z is z times that, so
 * at zoom z the frame holds (shorter side / z) source pixels across.
 *
 * Plain TypeScript: no React, no canvas.
 */

import { MIN_PHOTO_SIDE } from './photoCheck'

/** Zoom in no further than this many times "just covered". */
export const MAX_ZOOM = 5

/** The largest photo the browser sends, a side. Twice what the server keeps. */
export const MAX_OUTPUT_SIDE = 640

/** How much one press of + or − zooms by. */
const KEY_STEP = 1.25

export interface ZoomBounds {
  min: number
  max: number
}

/**
 * How far a picture of this size may be zoomed: from the frame just covered,
 * to five times that or to the point where the frame holds MIN_PHOTO_SIDE
 * source pixels across, whichever comes first. The pre-crop check has already
 * refused anything shorter than MIN_PHOTO_SIDE, so the range is never empty;
 * it is held at no zoom at all if it would be.
 */
export function zoomBounds(size: { width: number; height: number }): ZoomBounds {
  const shorter = Math.min(size.width, size.height)
  return { min: 1, max: Math.max(1, Math.min(MAX_ZOOM, shorter / MIN_PHOTO_SIDE)) }
}

function clamp(value: number, { min, max }: ZoomBounds): number {
  return Math.min(max, Math.max(min, value))
}

/**
 * What + and − do to the zoom: a step in or out, held to the bounds. `=` and
 * `_` are the same keys unshifted. Any other key is not a zoom key, and the
 * answer is null so the caller leaves it alone.
 */
export function zoomForKey(key: string, zoom: number, bounds: ZoomBounds): number | null {
  if (key === '+' || key === '=') return clamp(zoom * KEY_STEP, bounds)
  if (key === '-' || key === '_') return clamp(zoom / KEY_STEP, bounds)
  return null
}

/**
 * The side of the square photo sent for a crop that covers `cropSide` source
 * pixels: that many, up to MAX_OUTPUT_SIDE. Never more than the crop held,
 * because pixels that were not in the picture would only be a blur.
 */
export function outputSide(cropSide: number): number {
  return Math.min(MAX_OUTPUT_SIDE, Math.floor(cropSide))
}
