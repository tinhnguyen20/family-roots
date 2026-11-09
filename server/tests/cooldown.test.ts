/**
 * A per-key cooldown kept in memory: one go per key per window, as the
 * forgot-password route uses it for one reset email a minute per address.
 *
 * Pure, with the clock passed in, so no waiting.
 *
 * Usage: npm test
 */

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createCooldown } from '../src/lib/cooldown.js'

const MINUTE = 60_000

function clock() {
  let now = Date.parse('2026-12-01T12:00:00.000Z')
  return { now: () => now, advance: (ms: number) => { now += ms } }
}

test('the first go for a key is allowed, and another within the window is not', () => {
  const t = clock()
  const cooldown = createCooldown(MINUTE, t.now)
  assert.equal(cooldown.take('ada@example.com'), true)
  t.advance(MINUTE - 1)
  assert.equal(cooldown.take('ada@example.com'), false)
})

test('each key has its own window', () => {
  const t = clock()
  const cooldown = createCooldown(MINUTE, t.now)
  assert.equal(cooldown.take('ada@example.com'), true)
  assert.equal(cooldown.take('bob@example.com'), true)
})

test('a refused go does not move the window on', () => {
  const t = clock()
  const cooldown = createCooldown(MINUTE, t.now)
  cooldown.take('ada@example.com')
  t.advance(30_000)
  cooldown.take('ada@example.com')
  t.advance(30_000)
  assert.equal(cooldown.take('ada@example.com'), true)
})

test('once the window has passed, the key is allowed again', () => {
  const t = clock()
  const cooldown = createCooldown(MINUTE, t.now)
  cooldown.take('ada@example.com')
  t.advance(MINUTE)
  assert.equal(cooldown.take('ada@example.com'), true)
  assert.equal(cooldown.take('ada@example.com'), false)
})

test('it holds only the keys still cooling down, so asking about many addresses does not grow it for ever', () => {
  const t = clock()
  const cooldown = createCooldown(MINUTE, t.now)
  for (let i = 0; i < 1000; i++) cooldown.take(`someone.${i}@example.com`)
  assert.equal(cooldown.size(), 1000)
  t.advance(MINUTE)
  cooldown.take('one-more@example.com')
  assert.equal(cooldown.size(), 1)
})
