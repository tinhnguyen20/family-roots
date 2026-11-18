/**
 * Crop arithmetic tests.
 *
 * What the crop lets a person do with a picture, as numbers: how far it zooms
 * either way, what a key press does to the zoom, and how big the square it
 * sends is. The dialog that draws it is the harness's to test (e2e/photos.spec.ts).
 *
 * Usage: npm test
 */

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { outputSide, zoomBounds, zoomForKey } from './photoCrop'

test('zoom starts at "frame just covered" and goes to five times that on a large picture', () => {
  assert.deepEqual(zoomBounds({ width: 4000, height: 3000 }), { min: 1, max: 5 })
})

test('zoom stops before the crop would be under 64 source pixels across', () => {
  // 200 pixels on the shorter side: 64 of them fill the frame at 200/64.
  assert.deepEqual(zoomBounds({ width: 300, height: 200 }), { min: 1, max: 3.125 })
  assert.deepEqual(zoomBounds({ width: 200, height: 900 }), { min: 1, max: 3.125 })
})

test('a picture only just big enough does not zoom at all', () => {
  assert.deepEqual(zoomBounds({ width: 64, height: 100 }), { min: 1, max: 1 })
})

test('the photo sent is the crop at its own size up to 640, and never larger than the crop', () => {
  assert.equal(outputSide(300), 300)
  assert.equal(outputSide(640), 640)
  assert.equal(outputSide(2400), 640)
  // A fraction of a source pixel is not there to send.
  assert.equal(outputSide(300.7), 300)
})

test('plus and minus zoom in and out a step, and stop at the bounds', () => {
  const bounds = { min: 1, max: 5 }
  assert.equal(zoomForKey('+', 1, bounds), 1.25)
  assert.equal(zoomForKey('=', 1, bounds), 1.25)
  assert.equal(zoomForKey('-', 2.5, bounds), 2)
  assert.equal(zoomForKey('+', 4.5, bounds), 5)
  assert.equal(zoomForKey('-', 1.1, bounds), 1)
})

test('any other key leaves the zoom to someone else', () => {
  const bounds = { min: 1, max: 5 }
  for (const key of ['ArrowUp', 'Delete', 'Backspace', 'a', 'Enter']) {
    assert.equal(zoomForKey(key, 2, bounds), null, key)
  }
})
