/**
 * The email form on the sign-in screen: what it checks before sending, what it
 * says while a new password is typed, and what each server answer turns into.
 *
 * No React, no network: the form's decisions are pure, so the edge cases live
 * here rather than in the browser suite.
 *
 * Usage: npm test
 */

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { checkEmailForm, emailFormFailure, passwordHint } from './emailForm'

// ── before sending ────────────────────────────────────────────────

test('creating an account refuses a password under 12 characters before anything is sent', () => {
  assert.deepEqual(checkEmailForm('create', 'me@example.com', 'short pass'), {
    ok: false,
    error: 'use at least 12 characters',
  })
})

test('signing in sends a short password as it is: the length rule is for new passwords only', () => {
  // An account made before a rule was raised must still be able to sign in.
  assert.deepEqual(checkEmailForm('sign-in', 'me@example.com', 'short pass'), {
    ok: true,
    email: 'me@example.com',
    password: 'short pass',
  })
})

test('signing in with nothing in the password box asks for it rather than spending a try', () => {
  assert.deepEqual(checkEmailForm('sign-in', 'me@example.com', ''), { ok: false, error: 'enter your password' })
})

test('the address goes out trimmed and lower-cased, so "Me@Example.com " reaches its account', () => {
  const check = checkEmailForm('sign-in', ' Me@Example.com ', 'whatever it is')
  assert.deepEqual(check, { ok: true, email: 'me@example.com', password: 'whatever it is' })
})

test('the address is checked before the password, in either mode', () => {
  assert.deepEqual(checkEmailForm('create', 'me at example', ''), {
    ok: false,
    error: "that doesn't look like an email address",
  })
  assert.deepEqual(checkEmailForm('sign-in', '  ', ''), { ok: false, error: 'enter your email address' })
})

test('a password is sent untrimmed, since a space in one counts like any other character', () => {
  const check = checkEmailForm('create', 'me@example.com', '  twelve chars')
  assert.deepEqual(check, { ok: true, email: 'me@example.com', password: '  twelve chars' })
})

// ── while typing ──────────────────────────────────────────────────

test('creating an account says how long the password must be until it is long enough', () => {
  assert.equal(passwordHint('create', ''), 'use at least 12 characters')
  assert.equal(passwordHint('create', 'eleven char'), 'use at least 12 characters')
  assert.equal(passwordHint('create', 'twelve chars'), null)
  assert.equal(passwordHint('create', 'x'.repeat(129)), 'keep it to 128 characters')
})

test('signing in says nothing about length while typing', () => {
  assert.equal(passwordHint('sign-in', 'short'), null)
})

// ── what the server answered ──────────────────────────────────────

// What apiFetch throws: an ApiError carries the status and the body's `error`.
const answer = (status: number, error: string) => Object.assign(new Error(error), { status })

test('an address that already has an account says so and offers "sign in" and "forgot password?"', () => {
  assert.deepEqual(emailFormFailure(answer(409, 'an account with this email already exists')), {
    message: 'an account with this email already exists',
    offerSignIn: true,
  })
})

test('a refused sign-in gets the one generic line, whatever the body said, so it never tells which part missed', () => {
  assert.deepEqual(emailFormFailure(answer(401, 'Unauthorized')), {
    message: 'incorrect email or password',
    offerSignIn: false,
  })
})

test('a pause shows the server\'s line, which says to wait or reset', () => {
  const paused = 'too many wrong passwords. wait 15 minutes or reset your password'
  assert.deepEqual(emailFormFailure(answer(429, paused)), { message: paused, offerSignIn: false })
})

test('the per-IP limit is a 429 too, and says its own thing rather than blaming a password', () => {
  const limited = 'too many tries from here. wait a few minutes and try again'
  assert.equal(emailFormFailure(answer(429, limited)).message, limited)
})

test('a refused new password names the rule it broke, in the server\'s words', () => {
  // The common-password list is server-only, so this one can only come back from it.
  const rule = 'that password is too common. choose another'
  assert.deepEqual(emailFormFailure(answer(400, rule)), { message: rule, offerSignIn: false })
})

test('a server fault or no connection gets a plain line, never the server\'s own wording', () => {
  const plain = { message: "that didn't go through. try again in a moment", offerSignIn: false }
  assert.deepEqual(emailFormFailure(answer(500, 'Internal server error')), plain)
  assert.deepEqual(emailFormFailure(new TypeError('Failed to fetch')), plain)
  assert.deepEqual(emailFormFailure(null), plain)
})
