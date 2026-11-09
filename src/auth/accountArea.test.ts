/**
 * The dashboard's account area: what it offers an account, and what it says
 * when a change is refused.
 *
 * Usage: npm test
 */

import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  accountOffers,
  addEmailFailure,
  addPhoneFailure,
  changePasswordFailure,
  checkChangePassword,
  codeRequestFailure,
  emailStatus,
} from './accountArea'

const PHONE_ONLY = { phone: '+15555550100', email: null }
const EMAIL_ONLY = { phone: null, email: 'ann@example.com' }
const BOTH = { phone: '+15555550100', email: 'ann@example.com' }

const BOTH_ON = { phone: true, email: true }
const NOTHING = { addEmail: false, addPhone: false, changePassword: false }

// ── what the area offers ──────────────────────────────────────────

test('a phone account is offered an email and password when email is on', () => {
  assert.deepEqual(accountOffers(PHONE_ONLY, BOTH_ON), { addEmail: true, addPhone: false, changePassword: false })
})

test('an email account is offered a phone number and a new password', () => {
  assert.deepEqual(accountOffers(EMAIL_ONLY, BOTH_ON), { addEmail: false, addPhone: true, changePassword: true })
})

test('an account with both is offered only a new password', () => {
  assert.deepEqual(accountOffers(BOTH, BOTH_ON), { addEmail: false, addPhone: false, changePassword: true })
})

test('a method that is off is never offered: the server would answer 404', () => {
  assert.deepEqual(accountOffers(PHONE_ONLY, { phone: true, email: false }), NOTHING)
  assert.deepEqual(accountOffers(EMAIL_ONLY, { phone: false, email: true }), {
    addEmail: false,
    addPhone: false,
    changePassword: true,
  })
})

test('with email off there is no password to change, since it signs nobody in', () => {
  assert.deepEqual(accountOffers(BOTH, { phone: true, email: false }), NOTHING)
  assert.deepEqual(accountOffers(EMAIL_ONLY, { phone: true, email: false }), {
    addEmail: false,
    addPhone: true,
    changePassword: false,
  })
})

test('nothing is offered until the server has said which methods are on', () => {
  assert.deepEqual(accountOffers(PHONE_ONLY, null), NOTHING)
  assert.deepEqual(accountOffers(EMAIL_ONLY, null), NOTHING)
})

// ── what it says about the email ──────────────────────────────────

test('a confirmed email says so', () => {
  assert.equal(emailStatus({ email: 'ann@example.com', emailConfirmed: true }), 'confirmed')
})

test('an email still waiting on its link says it is not confirmed yet', () => {
  assert.equal(emailStatus({ email: 'ann@example.com', emailConfirmed: false }), 'not confirmed yet')
})

test('an account with no email has nothing to say about one', () => {
  assert.equal(emailStatus({ email: null, emailConfirmed: false }), null)
})

// ── changing the password: what is checked before sending ─────────

test('an empty current password is asked for, not sent as a wrong one that counts towards the pause', () => {
  assert.deepEqual(checkChangePassword('', 'a perfectly long new one'), { ok: false, error: 'enter your current password' })
})

test('the new password must meet the length rule', () => {
  assert.deepEqual(checkChangePassword('the old one', 'short'), { ok: false, error: 'use at least 12 characters' })
  assert.deepEqual(checkChangePassword('the old one', 'x'.repeat(129)), { ok: false, error: 'keep it to 128 characters' })
})

test('the current password is asked for first, as the form reads top to bottom', () => {
  assert.deepEqual(checkChangePassword('', ''), { ok: false, error: 'enter your current password' })
})

test('both passwords go as typed, spaces and all', () => {
  assert.deepEqual(checkChangePassword(' old one ', '  twelve chars  '), {
    ok: true,
    currentPassword: ' old one ',
    newPassword: '  twelve chars  ',
  })
})

test('a short current password is fine: the length rule is for new passwords only', () => {
  assert.equal(checkChangePassword('short', 'a perfectly long new one').ok, true)
})

// ── changing the password: what a refusal says ────────────────────

/** What apiFetch throws: an Error carrying the status and the body's `error`. */
const answer = (status: number, error: string) => Object.assign(new Error(error), { status })

const PAUSED = 'too many wrong passwords. wait 15 minutes or reset your password'

test('a wrong current password says so', () => {
  assert.equal(changePasswordFailure(answer(403, 'current password is incorrect')), 'current password is incorrect')
})

test('the pause says how long to wait, in the server words', () => {
  assert.equal(changePasswordFailure(answer(429, PAUSED)), PAUSED)
})

test('a new password the server refuses names the rule it broke', () => {
  // The common-password list never leaves the server, so only it can say so.
  assert.equal(changePasswordFailure(answer(400, 'that password is too common')), 'that password is too common')
})

test('a fault, a dropped connection or email switched off says it did not go through', () => {
  const didNot = "that didn't go through. try again in a moment"
  assert.equal(changePasswordFailure(answer(404, 'Not Found')), didNot)
  assert.equal(changePasswordFailure(answer(500, 'Internal Server Error')), didNot)
  assert.equal(changePasswordFailure(new TypeError('Failed to fetch')), didNot)
})

// ── adding an email and password: what a refusal says ─────────────

const DID_NOT = "that didn't go through. try again in a moment"

/** A refusal that leaves the form as it is, the words aside. */
const said = (message: string) => ({ message, reload: false, taken: false })

test('an address another account has is taken, in the fixed words', () => {
  assert.deepEqual(addEmailFailure(answer(409, 'an account with this email already exists')), {
    message: 'an account with this email already exists',
    reload: false,
    taken: true,
  })
})

test('an email added on another device since the page was drawn reloads the account, and the offer goes', () => {
  assert.deepEqual(addEmailFailure(answer(409, 'this account already has an email address')), {
    message: 'this account already has an email address',
    reload: true,
    taken: false,
  })
})

test('a malformed address, a refused password or the per-IP limit is said in the server words', () => {
  assert.deepEqual(addEmailFailure(answer(400, 'that password is too common')), said('that password is too common'))
  const limit = 'too many tries from here. wait a few minutes and try again'
  assert.deepEqual(addEmailFailure(answer(429, limit)), said(limit))
})

test('a fault or email switched off since the page was drawn says it did not go through', () => {
  assert.deepEqual(addEmailFailure(answer(404, 'Not Found')), said(DID_NOT))
  assert.deepEqual(addEmailFailure(new TypeError('Failed to fetch')), said(DID_NOT))
})

// ── adding a phone number: what a refusal says ────────────────────

test('a number another account uses is taken, in the fixed words', () => {
  // Found out only once the code has gone: the server checks the code last. So
  // the form goes back to the number, the thing to change.
  assert.deepEqual(addPhoneFailure(answer(409, 'another account already uses this number')), {
    message: 'another account already uses this number',
    reload: false,
    taken: true,
  })
})

test('a phone added on another device since the page was drawn reloads the account', () => {
  assert.deepEqual(addPhoneFailure(answer(409, 'this account already has a phone number')), {
    message: 'this account already has a phone number',
    reload: true,
    taken: false,
  })
})

test('a wrong code and the per-IP limit are said in the server words', () => {
  assert.deepEqual(addPhoneFailure(answer(400, 'incorrect or expired code')), said('incorrect or expired code'))
  const limit = 'too many tries from here. wait a few minutes and try again'
  assert.deepEqual(addPhoneFailure(answer(429, limit)), said(limit))
})

test('a fault or phone switched off says it did not go through', () => {
  assert.deepEqual(addPhoneFailure(answer(404, 'Not Found')), said(DID_NOT))
  assert.deepEqual(addPhoneFailure(answer(502, 'Bad Gateway')), said(DID_NOT))
})

test('asking for a code again too soon says to wait, in lowercase whatever the server wrote', () => {
  assert.equal(
    codeRequestFailure(answer(429, 'Please wait before requesting another code')),
    'wait a little, then ask for another code',
  )
})

test('any other trouble sending the code asks for the number to be checked', () => {
  const checkIt = "couldn't send a code to that number. check it and try again"
  assert.equal(codeRequestFailure(answer(500, 'Internal Server Error')), checkIt)
  assert.equal(codeRequestFailure(new TypeError('Failed to fetch')), checkIt)
})
