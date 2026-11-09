/**
 * The `user` on the wire.
 *
 * No server, no database: serializeUser is a pure function over the account
 * row, and every session route, GET /me and PATCH /me answer with what it
 * returns. Its shape is the contract in docs/specs/email-password-sign-in/README.md.
 *
 * Usage: npm test
 */

import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { User } from '../src/generated/prisma/client.js'
import { serializeUser } from '../src/lib/userView.js'

/** A row as an account that exists today has it: a phone and nothing else. */
const PHONE_ACCOUNT: User = {
  id: 'acct-phone',
  phone: '+15550000001',
  name: 'Brave Otter 42',
  createdAt: new Date('2026-01-02T03:04:05.000Z'),
  email: null,
  passwordHash: null,
  emailConfirmedAt: null,
  confirmBy: null,
  reminderSentAt: null,
  failedPasswordAttempts: 0,
  passwordPausedUntil: null,
}

const UNCONFIRMED: User = {
  ...PHONE_ACCOUNT,
  id: 'acct-unconfirmed',
  phone: null,
  name: 'Calm Heron 17',
  email: 'me@example.test',
  passwordHash: '$argon2id$v=19$m=19456,t=2,p=1$c2FsdA$aGFzaA',
  confirmBy: new Date('2026-12-08T10:00:00.000Z'),
  reminderSentAt: new Date('2026-12-01T10:00:00.000Z'),
  failedPasswordAttempts: 3,
  passwordPausedUntil: new Date('2026-11-08T10:15:00.000Z'),
}

test('an account from before email sign-in: its phone, no email, nothing to confirm', () => {
  assert.deepEqual(serializeUser(PHONE_ACCOUNT), {
    id: 'acct-phone',
    name: 'Brave Otter 42',
    phone: '+15550000001',
    email: null,
    emailConfirmed: false,
    confirmBy: null,
  })
})

test('an unconfirmed email account carries its confirm-by date as an ISO string', () => {
  assert.deepEqual(serializeUser(UNCONFIRMED), {
    id: 'acct-unconfirmed',
    name: 'Calm Heron 17',
    phone: null,
    email: 'me@example.test',
    emailConfirmed: false,
    confirmBy: '2026-12-08T10:00:00.000Z',
  })
})

test('a confirmed email reads as confirmed, with no date', () => {
  const confirmed = { ...UNCONFIRMED, emailConfirmedAt: new Date('2026-11-09T00:00:00.000Z'), confirmBy: null }
  const wire = serializeUser(confirmed)
  assert.equal(wire.emailConfirmed, true)
  assert.equal(wire.confirmBy, null)
})

test('nothing else on the row reaches the wire: no hash, no counters, no dates', () => {
  // The keys themselves, so a field added to the row later stays off the wire
  // until someone adds it here on purpose.
  assert.deepEqual(Object.keys(serializeUser(UNCONFIRMED)).sort(), [
    'confirmBy',
    'email',
    'emailConfirmed',
    'id',
    'name',
    'phone',
  ])
})
