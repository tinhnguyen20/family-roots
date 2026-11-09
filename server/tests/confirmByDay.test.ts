/**
 * An unconfirmed account's deadline: the end of a whole day everywhere, and
 * the day it is named by in the emails.
 *
 * Pure, with every moment written out in UTC, so no clock and no time zone.
 *
 * Usage: npm test
 */

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { confirmByDay, confirmByFrom } from '../src/lib/confirmByDay.js'

const at = (iso: string) => new Date(iso)

test('the deadline is the end of the day thirty days out, in the last zone to finish it', () => {
  assert.equal(confirmByFrom(at('2026-11-08T09:30:00.000Z'), 30).toISOString(), '2026-12-09T12:00:00.000Z')
})

test('which day is counted from is the UTC one, so a sign-up either side of midnight UTC differs by a day', () => {
  assert.equal(confirmByFrom(at('2026-11-08T23:59:59.999Z'), 30).toISOString(), '2026-12-09T12:00:00.000Z')
  assert.equal(confirmByFrom(at('2026-11-09T00:00:00.000Z'), 30).toISOString(), '2026-12-10T12:00:00.000Z')
})

test('a deadline is never less than the grace and never a day and a half more', () => {
  for (const iso of ['2026-11-08T00:00:00.000Z', '2026-11-08T12:00:00.000Z', '2026-11-08T23:59:59.999Z']) {
    const now = at(iso)
    const away = confirmByFrom(now, 30).getTime() - now.getTime()
    const DAY = 24 * 60 * 60 * 1000
    assert.ok(away > 30 * DAY && away <= 31.5 * DAY, `${iso}: ${away / DAY} days`)
  }
})

test('a deadline is named by the day it was made from', () => {
  const confirmBy = confirmByFrom(at('2026-11-08T09:30:00.000Z'), 30)
  assert.deepEqual(confirmByDay(confirmBy), { year: 2026, month: 12, day: 8 })
})

test('the year is carried across, since thirty days from December is January', () => {
  const confirmBy = confirmByFrom(at('2026-12-20T10:00:00.000Z'), 30)
  assert.deepEqual(confirmByDay(confirmBy), { year: 2027, month: 1, day: 19 })
})

test('any other moment is named by the day under way then in UTC−12, never a later one', () => {
  // 05:00 UTC on November 20 is still November 19 in UTC−12.
  assert.deepEqual(confirmByDay(at('2026-11-20T05:00:00.000Z')), { year: 2026, month: 11, day: 19 })
  // The first moment past a whole-day deadline belongs to the next day.
  assert.deepEqual(confirmByDay(at('2026-11-21T12:00:00.001Z')), { year: 2026, month: 11, day: 21 })
})
