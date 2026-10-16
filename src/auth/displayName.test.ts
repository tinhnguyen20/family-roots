/**
 * Display-name validation tests.
 *
 * No React, no network: validateDisplayName is a pure function, which is the
 * whole reason it was pulled out of the Dashboard's edit box.
 *
 * Usage: npm test
 */

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { MAX_DISPLAY_NAME, validateDisplayName } from './displayName'

const NEWLINE = String.fromCharCode(10)

// ── what it accepts ───────────────────────────────────────────────

test('a name comes back trimmed, so what is sent is what gets stored', () => {
  assert.deepEqual(validateDisplayName('  Bảo  '), { ok: true, name: 'Bảo' })
})

test('spaces inside a name are kept', () => {
  assert.deepEqual(validateDisplayName('Nguyen Van Bao'), { ok: true, name: 'Nguyen Van Bao' })
})

test('a name at the limit with trailing spaces is accepted', () => {
  // Length is measured after trimming, or padding a full-length name would
  // reject it for characters the server was never going to store.
  const full = 'x'.repeat(MAX_DISPLAY_NAME)
  assert.deepEqual(validateDisplayName(`${full}   `), { ok: true, name: full })
})

// ── what it rejects ───────────────────────────────────────────────

test('a blank name is rejected', () => {
  assert.equal(validateDisplayName('').ok, false)
})

test('a name of only whitespace is rejected', () => {
  assert.equal(validateDisplayName('    ').ok, false)
})

test('a name over the limit is rejected', () => {
  assert.equal(validateDisplayName('x'.repeat(MAX_DISPLAY_NAME + 1)).ok, false)
})

test('a name containing a newline is rejected', () => {
  // This string is rendered into other people's avatar tooltips, not just the
  // owner's own screen.
  assert.equal(validateDisplayName(`Bao${NEWLINE}Nguyen`).ok, false)
})

test('a rejection carries a message worth showing', () => {
  const result = validateDisplayName('')
  assert.equal(result.ok, false)
  if (!result.ok) assert.ok(result.error.length > 0)
})
