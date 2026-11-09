/**
 * Email address rules: the client's normalisation and shape check.
 *
 * No React, no network: both are pure, so the form can say "that doesn't look
 * like an email address" as you type, and sends the address the server will
 * store.
 *
 * Usage: npm test
 */

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { normalizeEmail, validateEmail } from './email'

// ── what it accepts ───────────────────────────────────────────────

test('an address with a capital and a trailing space comes back as it will be stored', () => {
  assert.deepEqual(validateEmail('Me@Example.com '), { ok: true, email: 'me@example.com' })
})

test('tags, dots and subdomains are not refused by a check that only looks at the shape', () => {
  for (const email of ['bao.nguyen+tree@mail.example.co.uk', 'a@b.c', 'bảo@ví-dụ.vn']) {
    assert.deepEqual(validateEmail(email), { ok: true, email })
  }
})

test('normalising trims and lower-cases, and judges nothing', () => {
  assert.equal(normalizeEmail('  Not An Address\t'), 'not an address')
})

// ── what it rejects ───────────────────────────────────────────────

test('a blank address, or one of only spaces, asks for an address', () => {
  for (const blank of ['', '   ']) {
    assert.deepEqual(validateEmail(blank), { ok: false, error: 'enter your email address' })
  }
})

test('anything not shaped something@something.something is refused', () => {
  const notAddresses = [
    'me',
    'me@example',
    '@example.com',
    'me@.com',
    'me@example.',
    'me@@example.com',
    'me@exa@mple.com',
    'me @example.com',
    'me@exam ple.com',
  ]
  for (const raw of notAddresses) {
    assert.deepEqual(
      validateEmail(raw),
      { ok: false, error: "that doesn't look like an email address" },
      `${JSON.stringify(raw)} should be refused`,
    )
  }
})
