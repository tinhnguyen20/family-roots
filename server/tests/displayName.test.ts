/**
 * Generated display name tests.
 *
 * No server, no database, no network: randomDisplayName is a pure function over
 * an injected rng, and updateMeSchema is plain zod.
 *
 * Usage: npm test
 */

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { ADJECTIVES, ANIMALS, randomDisplayName } from '../src/lib/displayName.js'
import { updateMeSchema } from '../src/lib/validation.js'

/** Adjective, animal, two digits — the one thing every generated name must be. */
const SHAPE = /^[A-Z][a-z]+ [A-Z][a-z]+ \d{2}$/

/** Yields each number in turn, then repeats the last one. */
function rngOf(...values: number[]): () => number {
  let i = 0
  return () => values[Math.min(i++, values.length - 1)]
}

// ── shape ─────────────────────────────────────────────────────────

test('a generated name is an adjective, an animal and a two-digit number', () => {
  // Real Math.random, many draws: the shape is invariant, so this cannot flake.
  for (let i = 0; i < 200; i++) {
    assert.match(randomDisplayName(), SHAPE)
  }
})

test('an rng at its extremes still names a real adjective and animal', () => {
  // A generator that indexes without clamping reads past the end at rng() === 1
  // and produces "undefined undefined NaN" — the shape check is what catches it.
  for (const value of [0, 0.5, 0.9999999, 1]) {
    assert.match(randomDisplayName(() => value), SHAPE)
  }
})

test('the same rng produces the same name', () => {
  const draw = () => randomDisplayName(rngOf(0.3, 0.7, 0.2))
  assert.equal(draw(), draw())
})

// ── the word lists ────────────────────────────────────────────────

test('no word appears twice in a list', () => {
  assert.equal(new Set(ADJECTIVES).size, ADJECTIVES.length)
  assert.equal(new Set(ANIMALS).size, ANIMALS.length)
})

// ── the contract with the rename route ────────────────────────────

test('a generated name is accepted by the schema the rename route validates against', () => {
  // The generator hands people a name they never typed, so it has to satisfy the
  // same rules as one they did. A word long enough to bust the length cap fails
  // here rather than on a real user's first sign-in.
  for (let i = 0; i < 200; i++) {
    assert.doesNotThrow(() => updateMeSchema.parse({ name: randomDisplayName() }))
  }
})

test('the longest possible generated name fits the schema', () => {
  const longest = (words: readonly string[]) =>
    words.reduce((a, b) => (b.length > a.length ? b : a))
  const worstCase = `${longest(ADJECTIVES)} ${longest(ANIMALS)} 99`
  assert.doesNotThrow(() => updateMeSchema.parse({ name: worstCase }))
})
