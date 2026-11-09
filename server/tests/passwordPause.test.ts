/**
 * The per-account pause on password sign-in: when wrong passwords pause an
 * account, for how long, and what clears it.
 *
 * Pure arithmetic over the two columns, so no database.
 *
 * Usage: npm test
 */

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { afterWrongPassword, isPaused, PAUSE_CLEARED, type PauseState } from '../src/lib/passwordPause.js'

const NOW = new Date('2026-12-01T12:00:00.000Z')
const MINUTE = 60_000
const at = (minutes: number) => new Date(NOW.getTime() + minutes * MINUTE)

/** `n` wrong passwords in a row, all at `when`, from `from`. */
function wrong(n: number, from: PauseState = PAUSE_CLEARED, when = NOW): PauseState {
  let state = from
  for (let i = 0; i < n; i++) state = afterWrongPassword(state, when)
  return state
}

test('nine wrong passwords in a row do not pause', () => {
  assert.equal(isPaused(wrong(9), NOW), false)
})

test('the tenth wrong password in a row pauses for 15 minutes from then', () => {
  const paused = wrong(10)
  assert.equal(isPaused(paused, NOW), true)
  assert.equal(isPaused(paused, at(14.99)), true)
  assert.equal(isPaused(paused, at(15)), false)
  assert.deepEqual(paused.passwordPausedUntil, at(15))
})

test('a wrong password while paused does not stretch the pause', () => {
  const paused = wrong(10)
  const again = afterWrongPassword(paused, at(10))
  assert.deepEqual(again.passwordPausedUntil, at(15))
})

test('once a pause has run out, it takes ten more wrong passwords to pause again', () => {
  const later = at(16)
  const ranOut = wrong(10)
  assert.equal(isPaused(wrong(9, ranOut, later), later), false)
  assert.equal(isPaused(wrong(10, ranOut, later), later), true)
})

test('a cleared account is not paused, and counts from nothing', () => {
  assert.equal(isPaused(PAUSE_CLEARED, NOW), false)
  assert.equal(isPaused(wrong(9, PAUSE_CLEARED), NOW), false)
})
