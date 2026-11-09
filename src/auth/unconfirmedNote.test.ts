/**
 * What the dashboard note and the share screen say to an account that has not
 * confirmed its email.
 *
 * Pure: the note's clock is passed in, so these tests pick their own today,
 * built from local fields the way the viewer's clock reads.
 *
 * Usage: npm test
 */

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { checkCorrection, correctionFailure, isUnconfirmed, noteSentence, resendFailure } from './unconfirmedNote'

/**
 * The deadline the server sets for a day, the moment it has ended everywhere,
 * as an ISO string the way the server sends it (see ./confirmBy.test.ts).
 */
function deadline(year: number, month: number, day: number): string {
  return new Date(Date.UTC(year, month - 1, day + 1, 12)).toISOString()
}

/** Mid-morning on November 8, 2026, the viewer's today in every test below. */
const NOW = new Date(2026, 10, 8, 9, 30)

/** The sentence as it reads, with the date set inside it. */
function read(confirmBy: string, now = NOW): string {
  const { before, date, after } = noteSentence(confirmBy, now)
  return before + date + after
}

// ── the sentence ──────────────────────────────────────────────────

test('a month out, it says sharing waits and what goes after the day, with the date in words', () => {
  // After, not on: the deletion waits until the day has ended everywhere, which
  // for most readers is some way into their next day.
  assert.equal(
    read(deadline(2026, 12, 8)),
    "until your email is confirmed you can't share a tree. if it isn't confirmed by December 8, 2026, " +
      'this account and the trees you started will be deleted after that day.',
  )
})

test('the date is its own part, so it can be set in type apart from the words', () => {
  assert.equal(noteSentence(deadline(2026, 12, 8), NOW).date, 'December 8, 2026')
})

test('within the week it says how soon beside the date', () => {
  assert.equal(
    read(deadline(2026, 11, 11)),
    "until your email is confirmed you can't share a tree. if it isn't confirmed by November 11, 2026 (in 3 days), " +
      'this account and the trees you started will be deleted after that day.',
  )
  assert.match(read(deadline(2026, 11, 9)), /by November 9, 2026 \(tomorrow\), this account/)
})

test('on the day itself it says today', () => {
  assert.match(read(deadline(2026, 11, 8)), /by November 8, 2026 \(today\), this account/)
})

test('once the day has gone it says the deletion can come at any time, not that it is to come', () => {
  // The account outlives its date while the purge is off, in dry-run, or has
  // not run yet this hour. "will be deleted after that day" would be a day past.
  assert.equal(
    read(deadline(2026, 11, 6)),
    "until your email is confirmed you can't share a tree. it was due by November 6, 2026, " +
      'so this account and the trees you started can be deleted at any time.',
  )
})

// ── who is asked ──────────────────────────────────────────────────

test('an account with a confirm-by date is unconfirmed', () => {
  assert.equal(isUnconfirmed({ confirmBy: deadline(2026, 12, 8) }), true)
})

test('nothing else makes an account unconfirmed: a phone account whose added email is not confirmed yet risks nothing', () => {
  // The spec's one test is confirmBy. A phone account that adds an email has
  // emailConfirmed false and no date, and may share its trees all along.
  assert.equal(isUnconfirmed({ confirmBy: null }), false)
})

test('nobody signed in is not asked to confirm anything', () => {
  assert.equal(isUnconfirmed(null), false)
})

// ── "send it again" ───────────────────────────────────────────────

// What apiFetch throws: an ApiError carries the status and the body's `error`.
const answer = (status: number, error: string) => Object.assign(new Error(error), { status })

test('asked again within the minute, it says when to ask, quietly: the last link is still on its way', () => {
  assert.deepEqual(resendFailure(answer(429, 'you can ask again in a minute')), {
    message: 'you can ask again in a minute',
    failed: false,
    confirmed: false,
  })
})

test('an email confirmed meanwhile, on another device, is news to reload rather than a failure', () => {
  assert.deepEqual(resendFailure(answer(409, 'your email is already confirmed')), {
    message: 'your email is already confirmed',
    failed: false,
    confirmed: true,
  })
})

test('a fault or a dropped connection says to try again, and is a failure', () => {
  for (const err of [answer(500, 'Internal Server Error'), answer(404, 'Not Found'), new TypeError('Failed to fetch')]) {
    assert.deepEqual(resendFailure(err), {
      message: "that didn't go through. try again in a moment",
      failed: true,
      confirmed: false,
    })
  }
})

// ── "wrong address? change it" ────────────────────────────────────

test('the new address is checked and normalised before anything is sent', () => {
  assert.deepEqual(checkCorrection('  Ann@Example.COM ', 'ann@exmaple.com'), { ok: true, email: 'ann@example.com' })
  assert.deepEqual(checkCorrection('ann@', 'ann@exmaple.com'), {
    ok: false,
    error: "that doesn't look like an email address",
  })
})

test('the address the link already went to is no correction, and says how to get the link again', () => {
  // The server answers the same address without sending anything, so "sent"
  // would be untrue.
  assert.deepEqual(checkCorrection('ANN@example.com', 'ann@example.com'), {
    ok: false,
    error: 'the link already went there. press “send it again” for a new one',
  })
})

test('an address another account has is refused in the words sign-up uses', () => {
  assert.deepEqual(correctionFailure(answer(409, 'an account with this email already exists')), {
    message: 'an account with this email already exists',
    failed: true,
    confirmed: false,
  })
})

test('an email confirmed meanwhile cannot be changed, and is news to reload', () => {
  assert.deepEqual(correctionFailure(answer(409, 'a confirmed email address cannot be changed')), {
    message: 'your email is already confirmed',
    failed: false,
    confirmed: true,
  })
})

test('a refused address, or the limit on corrections, says what the server said', () => {
  const refusals: [number, string][] = [
    [400, "that doesn't look like an email address"],
    [429, 'too many tries from here. wait a few minutes and try again'],
  ]
  for (const [status, words] of refusals) {
    assert.deepEqual(correctionFailure(answer(status, words)), { message: words, failed: true, confirmed: false })
  }
})

test('a fault says to try again', () => {
  assert.deepEqual(correctionFailure(new TypeError('Failed to fetch')), {
    message: "that didn't go through. try again in a moment",
    failed: true,
    confirmed: false,
  })
})
