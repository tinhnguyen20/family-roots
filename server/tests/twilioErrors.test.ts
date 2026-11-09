/**
 * Twilio error translation tests.
 *
 * No server, no network: signInErrorFor only reads the code off whatever the
 * Twilio client threw.
 *
 * Usage: npm test
 */

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { HttpError } from '../src/middleware/errorHandler.js'
import { isCodeRefusal, signInErrorFor, UNVERIFIED_NUMBER_MESSAGE } from '../src/lib/twilioErrors.js'

/** The shape of the RestException a trial account throws for an unverified number. */
function restException(code: number, status: number) {
  return Object.assign(new Error('Twilio said no'), { status, code, moreInfo: `https://www.twilio.com/docs/errors/${code}` })
}

test('an unverified number on a trial account becomes a 403 that says what to do', () => {
  const shown = signInErrorFor(restException(21608, 403))
  assert.ok(shown instanceof HttpError)
  assert.equal(shown.status, 403)
  assert.equal(shown.message, UNVERIFIED_NUMBER_MESSAGE)
  assert.match(shown.message, /contact the system admin/)
})

test('any other Twilio failure is left for the generic 500', () => {
  assert.equal(signInErrorFor(restException(20003, 401)), null)
  assert.equal(signInErrorFor(new Error('socket hang up')), null)
  assert.equal(signInErrorFor(undefined), null)
})

test('a code Twilio has nothing to check against counts as a wrong code', () => {
  // No pending verification for the number: it expired, was used, or was never sent.
  assert.equal(isCodeRefusal(restException(20404, 404)), true)
  // Too many checks against one verification.
  assert.equal(isCodeRefusal(restException(60202, 429)), true)
})

test('any other failure checking a code is not a wrong code', () => {
  assert.equal(isCodeRefusal(restException(20003, 401)), false)
  assert.equal(isCodeRefusal(new Error('socket hang up')), false)
  assert.equal(isCodeRefusal(undefined), false)
})
