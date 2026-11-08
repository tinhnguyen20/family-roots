/**
 * How the dashboard note words an account's confirm-by date.
 *
 * Pure: the note's clock is passed in, so these tests pick their own today.
 * Every moment is built from local fields, the way the viewer's own clock reads,
 * so the expected day is the same wherever the tests run.
 *
 * Usage: npm test
 */

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { confirmByInWords } from './confirmBy'

/** A moment on the viewer's clock, as an ISO string the way the server sends it. */
function at(year: number, month: number, day: number, hour = 12, minute = 0): string {
  return new Date(year, month - 1, day, hour, minute).toISOString()
}

/** Mid-morning on November 8, 2026, the viewer's today in every test below. */
const NOW = new Date(2026, 10, 8, 9, 30)

// ── the date ──────────────────────────────────────────────────────

test('a month out, the note gets the date in words and nothing about how soon', () => {
  assert.deepEqual(confirmByInWords(at(2026, 12, 8), NOW), {
    date: 'December 8, 2026',
    daysAway: 30,
    soon: null,
  })
})

// ── how soon ──────────────────────────────────────────────────────

test('on the day itself it says today', () => {
  assert.deepEqual(confirmByInWords(at(2026, 11, 8, 17), NOW), {
    date: 'November 8, 2026',
    daysAway: 0,
    soon: 'today',
  })
})

test('the day before, it says tomorrow, however few hours are left', () => {
  const lateTonight = new Date(2026, 10, 8, 23, 50)
  assert.deepEqual(confirmByInWords(at(2026, 11, 9, 0, 10), lateTonight), {
    date: 'November 9, 2026',
    daysAway: 1,
    soon: 'tomorrow',
  })
})

test('within the week it counts the days', () => {
  assert.equal(confirmByInWords(at(2026, 11, 10), NOW).soon, 'in 2 days')
  assert.equal(confirmByInWords(at(2026, 11, 14), NOW).soon, 'in 6 days')
})

test('a week out it is not close yet, the same seven days the Calendar view calls soon', () => {
  assert.deepEqual(confirmByInWords(at(2026, 11, 15), NOW), {
    date: 'November 15, 2026',
    daysAway: 7,
    soon: null,
  })
})

test('a day already gone says nothing about how soon, and its days away are negative', () => {
  // The account outlives its date when the purge is off, in dry-run, or has not
  // run yet this hour. The note tells this case apart by daysAway.
  assert.deepEqual(confirmByInWords(at(2026, 11, 6), NOW), {
    date: 'November 6, 2026',
    daysAway: -2,
    soon: null,
  })
})

// ── whose day ─────────────────────────────────────────────────────

test('the day is the one on the viewer’s clock, not the UTC date in the string', () => {
  // Just after midnight and just before it: one of the two is on another UTC
  // date anywhere but Greenwich, and both are November 20 here.
  for (const hour of [0, 23]) {
    assert.equal(confirmByInWords(at(2026, 11, 20, hour, 30), NOW).date, 'November 20, 2026')
  }
})

test('the year is always said, since thirty days from December is January', () => {
  const lateDecember = new Date(2026, 11, 20, 10)
  assert.equal(confirmByInWords(at(2027, 1, 19), lateDecember).date, 'January 19, 2027')
})
