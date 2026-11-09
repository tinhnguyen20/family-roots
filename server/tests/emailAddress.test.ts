/**
 * The rules an email address meets before it is stored or matched.
 *
 * Usage: npm test
 */

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { checkEmailAddress } from '../src/lib/emailAddress.js'

test('an address is stored trimmed and lower-cased', () => {
  assert.deepEqual(checkEmailAddress('  Ada.Lovelace@Example.COM '), { ok: true, email: 'ada.lovelace@example.com' })
})

test('an empty address and a malformed one are refused with interface copy', () => {
  assert.deepEqual(checkEmailAddress('   '), { ok: false, error: 'enter your email address' })
  for (const raw of ['ada', 'ada@example', 'ada @example.com', '@example.com', 'ada@.com']) {
    assert.deepEqual(checkEmailAddress(raw), { ok: false, error: "that doesn't look like an email address" }, raw)
  }
})

test('an address longer than any mail server accepts is refused', () => {
  const local = 'a'.repeat(64)
  const fits = `${local}@${'b'.repeat(254 - 64 - 1 - 4)}.com`
  assert.equal(checkEmailAddress(fits).ok, true)
  assert.equal(checkEmailAddress(`b${fits}`).ok, false)
})
