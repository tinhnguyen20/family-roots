/**
 * How the dashboard note words an account's confirm-by date.
 *
 * Pure: the note's clock is passed in, so these tests pick their own today.
 * Today is built from local fields, the way the viewer's own clock reads; every
 * deadline is a whole-day one, written in UTC the way the server sets it. So
 * the expected words are the same wherever the tests run.
 *
 * Usage: npm test
 */

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { confirmByInWords } from './confirmBy'

/**
 * The deadline the server sets for a day: the moment it has ended everywhere,
 * 12:00 UTC the next day (server/src/lib/confirmByDay.ts), as an ISO string
 * the way the server sends it.
 */
function deadline(year: number, month: number, day: number): string {
  return new Date(Date.UTC(year, month - 1, day + 1, 12)).toISOString()
}

/** Mid-morning on November 8, 2026, the viewer's today in every test below. */
const NOW = new Date(2026, 10, 8, 9, 30)

// ── the date ──────────────────────────────────────────────────────

test('a month out, the note gets the date in words and nothing about how soon', () => {
  assert.deepEqual(confirmByInWords(deadline(2026, 12, 8), NOW), {
    date: 'December 8, 2026',
    daysAway: 30,
    soon: null,
  })
})

// ── how soon ──────────────────────────────────────────────────────

test('on the day itself it says today', () => {
  assert.deepEqual(confirmByInWords(deadline(2026, 11, 8), NOW), {
    date: 'November 8, 2026',
    daysAway: 0,
    soon: 'today',
  })
})

test('the day before, it says tomorrow, late at night as in the morning', () => {
  const lateTonight = new Date(2026, 10, 8, 23, 50)
  assert.deepEqual(confirmByInWords(deadline(2026, 11, 9), lateTonight), {
    date: 'November 9, 2026',
    daysAway: 1,
    soon: 'tomorrow',
  })
})

test('within the week it counts the days', () => {
  assert.equal(confirmByInWords(deadline(2026, 11, 10), NOW).soon, 'in 2 days')
  assert.equal(confirmByInWords(deadline(2026, 11, 14), NOW).soon, 'in 6 days')
})

test('a week out it is not close yet, the same seven days the Calendar view calls soon', () => {
  assert.deepEqual(confirmByInWords(deadline(2026, 11, 15), NOW), {
    date: 'November 15, 2026',
    daysAway: 7,
    soon: null,
  })
})

test('a day already gone says nothing about how soon, and its days away are negative', () => {
  // The account outlives its date when the purge is off, in dry-run, or has not
  // run yet this hour. The note tells this case apart by daysAway.
  assert.deepEqual(confirmByInWords(deadline(2026, 11, 6), NOW), {
    date: 'November 6, 2026',
    daysAway: -2,
    soon: null,
  })
})

// ── whose day ─────────────────────────────────────────────────────

test('the day is the one the deadline was set for, wherever the viewer is', () => {
  const zone = process.env.TZ
  try {
    // The first zone to start a day and the last to finish it.
    for (const tz of ['Pacific/Kiritimati', 'Etc/GMT+12']) {
      process.env.TZ = tz
      assert.equal(confirmByInWords(deadline(2026, 11, 20), NOW).date, 'November 20, 2026', tz)
    }
  } finally {
    if (zone === undefined) delete process.env.TZ
    else process.env.TZ = zone
  }
})

test('any other moment is named by the day under way then in UTC−12, never a later one', () => {
  // 05:00 UTC on November 20 is still November 19 in UTC−12.
  assert.equal(confirmByInWords('2026-11-20T05:00:00.000Z', NOW).date, 'November 19, 2026')
  // The first moment past a whole-day deadline belongs to the next day.
  assert.equal(confirmByInWords('2026-11-21T12:00:00.001Z', NOW).date, 'November 21, 2026')
})

test('the year is always said, since thirty days from December is January', () => {
  const lateDecember = new Date(2026, 11, 20, 10)
  assert.equal(confirmByInWords(deadline(2027, 1, 19), lateDecember).date, 'January 19, 2027')
})
