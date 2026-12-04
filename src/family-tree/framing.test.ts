/**
 * Framing tests.
 *
 * Pure arithmetic: a box on the paper, a canvas, what is covering it, and the
 * viewport that shows the box whole. No React, no canvas, no DOM.
 *
 * Usage: npm test
 */

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { standsInView, viewportShowing, type Covered } from './framing'
import type { FamilyBox } from './families'
import type { Viewport } from './types'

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

test('a couple over three children, wider than a phone, is zoomed out until all five are on screen', () => {
  // 3 × 140px boxes and two 40px gaps: 500px of paper on a 390px phone.
  const three: FamilyBox = { x: 400, y: 240, width: 500, height: 238 }

  assertWhole(three, PHONE, CHROME)
})

test('the canvas is never zoomed in past natural size, however much room there is', () => {
  const tiny: FamilyBox = { x: 0, y: 0, width: 140, height: 58 }

  assert.equal(viewportShowing(tiny, { width: 2400, height: 1400 }, NOTHING).zoom, 1)
})

test('seven children on a phone are all on screen, however far out that takes the canvas', () => {
  const viewport = viewportShowing(WIDE, PHONE, CHROME)

  assertWhole(WIDE, PHONE, CHROME)
  // Past the 0.4 a pinch stops at: the whole row is 1340px of paper.
  assert.ok(viewport.zoom < 0.4)
})

test('a family taller than the canvas is shown whole, its parents and its children both', () => {
  const tall: FamilyBox = { x: 0, y: 0, width: 140, height: 1200 }

  assertWhole(tall, PHONE, CHROME)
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

test('a family is in the middle from side to side, whatever the controls in the corner take', () => {
  const tall: FamilyBox = { x: 0, y: 0, width: 140, height: 600 }
  for (const canvas of [PHONE, { width: 1200, height: 650 }]) {
    for (const box of [SMALL, WIDE, tall]) {
      const seen = onScreen(box, viewportShowing(box, canvas, CHROME))

      assert.ok(Math.abs(seen.left - (canvas.width - seen.right)) < 0.001)
      assertWhole(box, canvas, CHROME)
    }
  }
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

/** A person's box, in screen pixels from the canvas's top-left corner. */
const boxAt = (left: number, top: number) => ({ left, top, right: left + 140, bottom: top + 58 })

test('a box wholly on an uncovered canvas is in view', () => {
  assert.equal(standsInView(boxAt(100, 100), PHONE, NOTHING), true)
})

test('a box cut by any edge of the canvas is not in view', () => {
  assert.equal(standsInView(boxAt(-20, 100), PHONE, NOTHING), false)
  assert.equal(standsInView(boxAt(100, -20), PHONE, NOTHING), false)
  assert.equal(standsInView(boxAt(300, 100), PHONE, NOTHING), false)
  assert.equal(standsInView(boxAt(100, 460), PHONE, NOTHING), false)
})

test('a box under the search line or the bar along the bottom is not in view', () => {
  assert.equal(standsInView(boxAt(100, 40), PHONE, CHROME), false)
  assert.equal(standsInView(boxAt(100, 350), PHONE, CHROME), false)
  assert.equal(standsInView(boxAt(100, 200), PHONE, CHROME), true)
})

test('a box under the zoom controls is not in view, and one beside them is', () => {
  // The controls take the right 46px from 175px above the bottom edge.
  assert.equal(standsInView(boxAt(230, 300), PHONE, CHROME), false)
  assert.equal(standsInView(boxAt(200, 300), PHONE, CHROME), true)
  assert.equal(standsInView(boxAt(230, 200), PHONE, CHROME), true)
})
