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
import { signInView } from './signInView'

// ── both on ───────────────────────────────────────────────────────

test('with both on, phone comes first and email is one press away', () => {
  assert.deepEqual(signInView({ phone: true, email: true }, 'phone'), { show: 'phone', other: 'email' })
})

test('with both on, having switched to email shows email and offers phone back', () => {
  assert.deepEqual(signInView({ phone: true, email: true }, 'email'), { show: 'email', other: 'phone' })
})

// ── one on ────────────────────────────────────────────────────────

test('with only phone on, only phone appears, whatever was chosen', () => {
  assert.deepEqual(signInView({ phone: true, email: false }, 'phone'), { show: 'phone', other: null })
  assert.deepEqual(signInView({ phone: true, email: false }, 'email'), { show: 'phone', other: null })
})

test('with only email on, only email appears, even though phone is the usual first', () => {
  assert.deepEqual(signInView({ phone: false, email: true }, 'phone'), { show: 'email', other: null })
})

// ── not known yet ─────────────────────────────────────────────────

test('while the server is being asked, no method is drawn, so none flashes up and vanishes', () => {
  assert.deepEqual(signInView(null, 'phone'), { show: null, other: null })
})
