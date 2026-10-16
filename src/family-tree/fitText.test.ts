import assert from 'node:assert/strict'
import { test } from 'node:test'
import { fittedFontSize } from './fitText'

test('a line that already fits is left at its designed size', () => {
  assert.equal(fittedFontSize({ content: 60, available: 82, base: 16, min: 9 }), 16)
})

test('a line too wide shrinks by just enough to fit', () => {
  // 123px of text in 82px of room: two thirds of the size it was asking for.
  assert.equal(fittedFontSize({ content: 123, available: 82, base: 15, min: 9 }), 10)
})

test('a name long enough to shrink past legibility stops at the floor', () => {
  // The line is left to trail off in an ellipsis rather than shrink to 4px.
  assert.equal(fittedFontSize({ content: 300, available: 82, base: 15, min: 9 }), 9)
})

test('a line with no room yet — a node not laid out — keeps its designed size', () => {
  assert.equal(fittedFontSize({ content: 0, available: 0, base: 15, min: 9 }), 15)
})
