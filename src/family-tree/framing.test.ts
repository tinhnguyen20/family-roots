/**
 * Framing tests.
 *
 * Pure arithmetic: a box on the paper, a canvas, what is covering it, and the
 * viewport that shows the box whole, or as much of it as can be read. No
 * React, no canvas, no DOM.
 *
 * Usage: npm test
 */

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { READABLE_ZOOM, viewportShowing, type Covered } from './framing'
import type { FamilyBox } from './families'
import { NODE_H, type Viewport } from './types'

const PHONE = { width: 390, height: 500 }
const NOTHING: Covered = { top: 0, bottom: 0, corner: null }
/** A search line along the top, a bar and a note along the bottom, zoom controls in the corner. */
const CHROME: Covered = { top: 64, bottom: 110, corner: { width: 46, height: 175 } }

/** A couple over two children. */
const SMALL: FamilyBox = { x: 460, y: 240, width: 380, height: 238 }
/** Seven children in a row. */
const WIDE: FamilyBox = { x: 400, y: 360, width: 1340, height: 238 }

/** Where the box ends up on screen under a viewport. */
const onScreen = (box: FamilyBox, viewport: Viewport) => ({
  left: box.x * viewport.zoom + viewport.x,
  top: box.y * viewport.zoom + viewport.y,
  right: (box.x + box.width) * viewport.zoom + viewport.x,
  bottom: (box.y + box.height) * viewport.zoom + viewport.y,
})

/** Inside the canvas and under nothing that covers it. */
function assertWhole(box: FamilyBox, canvas: { width: number; height: number }, covered: Covered) {
  const seen = onScreen(box, viewportShowing(box, canvas, covered))
  assert.ok(seen.left >= 0 && seen.right <= canvas.width, 'inside the canvas, side to side')
  assert.ok(seen.top >= covered.top, 'below what covers the top')
  assert.ok(seen.bottom <= canvas.height - covered.bottom, 'above what covers the bottom')
  if (covered.corner) {
    const besideIt = seen.right <= canvas.width - covered.corner.width
    const aboveIt = seen.bottom <= canvas.height - covered.corner.height
    assert.ok(besideIt || aboveIt, 'clear of the corner')
  }
}

test('a family that fits is shown at its natural size, whole', () => {
  const viewport = viewportShowing(SMALL, { width: 1200, height: 650 }, CHROME)

  assert.equal(viewport.zoom, 1)
  assertWhole(SMALL, { width: 1200, height: 650 }, CHROME)
})

test('the canvas is never zoomed in past natural size, however much room there is', () => {
  const tiny: FamilyBox = { x: 0, y: 0, width: 140, height: 58 }

  assert.equal(viewportShowing(tiny, { width: 2400, height: 1400 }, NOTHING).zoom, 1)
})

test('a family wider than the canvas is shown at a size its names can be read, not shrunk to fit', () => {
  const viewport = viewportShowing(WIDE, PHONE, CHROME)

  // Whole, it would take a zoom of about 0.26: a node 36px wide.
  assert.equal(viewport.zoom, READABLE_ZOOM)
})

test('a family too wide to show whole keeps its middle in the middle, and runs off both sides alike', () => {
  const seen = onScreen(WIDE, viewportShowing(WIDE, PHONE, CHROME))

  // Above the zoom controls, where a wide family keeps the full width.
  assert.equal(Math.round(-seen.left), Math.round(seen.right - PHONE.width))
  assert.ok(seen.left < 0 && seen.right > PHONE.width)
})

test('a family taller than the canvas is shown at a size its names can be read', () => {
  const tall: FamilyBox = { x: 0, y: 0, width: 140, height: 1200 }

  assert.equal(viewportShowing(tall, PHONE, CHROME).zoom, READABLE_ZOOM)
})

test('a family too tall to show whole keeps its top row, the parents, whole and under nothing', () => {
  const tall: FamilyBox = { x: 0, y: 0, width: 140, height: 1200 }
  const seen = onScreen(tall, viewportShowing(tall, PHONE, CHROME))
  const parentsBottom = seen.top + NODE_H * READABLE_ZOOM

  assert.ok(seen.top >= CHROME.top, 'below what covers the top')
  assert.ok(parentsBottom <= PHONE.height - CHROME.bottom, 'above what covers the bottom')
})

test('the family stands in the middle of the room it is given', () => {
  const canvas = { width: 1000, height: 600 }
  const seen = onScreen(SMALL, viewportShowing(SMALL, canvas, NOTHING))

  assert.equal(seen.left, canvas.width - seen.right)
  assert.equal(seen.top, canvas.height - seen.bottom)
})

test('a wide family goes above the corner, where it keeps the width', () => {
  const seen = onScreen(WIDE, viewportShowing(WIDE, PHONE, CHROME))

  assert.ok(seen.bottom <= PHONE.height - CHROME.corner!.height)
  assert.ok(seen.right > PHONE.width - CHROME.corner!.width)
})

test('a tall family goes beside the corner, where it keeps the height', () => {
  const tall: FamilyBox = { x: 0, y: 0, width: 140, height: 600 }
  const seen = onScreen(tall, viewportShowing(tall, PHONE, CHROME))

  assert.ok(seen.right <= PHONE.width - CHROME.corner!.width)
  assert.ok(seen.bottom > PHONE.height - CHROME.corner!.height)
})

test('a canvas with no room left still answers with a zoom above zero', () => {
  const viewport = viewportShowing(SMALL, { width: 390, height: 120 }, CHROME)

  assert.ok(viewport.zoom > 0)
  assert.ok(Number.isFinite(viewport.x) && Number.isFinite(viewport.y))
})
