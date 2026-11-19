/**
 * Which sign-in method the screen draws, from what GET /api/auth/methods said.
 *
 * Pure: no React and no network, so every combination of the setting is a
 * line here rather than a browser run.
 *
 * Usage: npm test
 */

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { PHONE_SIGN_IN, signInView } from './signInView'

// ── phone is switched off ─────────────────────────────────────────

test('with phone switched off, email shows and nothing offers phone, whatever the server says', () => {
  assert.equal(PHONE_SIGN_IN, false)
  for (const chosen of ['phone', 'email'] as const) {
    assert.deepEqual(signInView({ phone: true, email: true }, chosen), { show: 'email', other: null })
    assert.deepEqual(signInView({ phone: false, email: true }, chosen), { show: 'email', other: null })
    assert.deepEqual(signInView({ phone: true, email: false }, chosen), { show: 'email', other: null })
  }
})

// ── not known yet ─────────────────────────────────────────────────

test('while the server is being asked, no method is drawn, so none flashes up and vanishes', () => {
  assert.deepEqual(signInView(null, 'email'), { show: null, other: null })
})
