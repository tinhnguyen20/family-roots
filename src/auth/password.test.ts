/**
 * Password length rules: the client's copy of the server's.
 *
 * No React, no network: checkPasswordLength is pure, so the form can say a
 * password is too short while it is being typed instead of after a round trip.
 *
 * Usage: npm test
 */

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { MAX_PASSWORD, MIN_PASSWORD, checkPasswordLength } from './password'

// ── the limits ────────────────────────────────────────────────────

test('the limits are 12 and 128, as the server has them', () => {
  assert.equal(MIN_PASSWORD, 12)
  assert.equal(MAX_PASSWORD, 128)
})

test('11 characters is too short and 12 is enough', () => {
  assert.deepEqual(checkPasswordLength('x'.repeat(11)), { ok: false, error: 'use at least 12 characters' })
  assert.deepEqual(checkPasswordLength('x'.repeat(12)), { ok: true })
})

test('128 characters is allowed and 129 is too long', () => {
  assert.deepEqual(checkPasswordLength('x'.repeat(128)), { ok: true })
  assert.deepEqual(checkPasswordLength('x'.repeat(129)), { ok: false, error: 'keep it to 128 characters' })
})

// ── what counts as a character ────────────────────────────────────

test('a character outside the basic plane counts once, not as the two halves JavaScript stores', () => {
  // 11 of these is 22 UTF-16 units, so counting with .length would let it through.
  assert.equal(checkPasswordLength('🌳'.repeat(11)).ok, false)
  // And 128 of them is 256 units, which .length would refuse.
  assert.equal(checkPasswordLength('🌳'.repeat(128)).ok, true)
})

test('length is counted after NFKC, which is what the server checks and hashes', () => {
  // "é" typed as e plus a combining accent is two code points; NFKC makes it
  // one. Twelve code points as typed, six once normalised: too short.
  const decomposed = 'é'.repeat(6)
  assert.equal([...decomposed].length, 12)
  assert.deepEqual(checkPasswordLength(decomposed), { ok: false, error: 'use at least 12 characters' })
})

test('NFKC can lengthen a password too, and the longer count is the one that holds', () => {
  // The "ffi" ligature is one code point and becomes three letters.
  assert.deepEqual(checkPasswordLength('ﬃ'.repeat(4)), { ok: true })
  assert.equal(checkPasswordLength('ﬃ'.repeat(43)).ok, false)
})

test('spaces at either end are counted, not trimmed away', () => {
  assert.deepEqual(checkPasswordLength(` ${'x'.repeat(10)} `), { ok: true })
})
