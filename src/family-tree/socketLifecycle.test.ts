/**
 * Socket lifecycle tests.
 *
 * Two ways to get this wrong, both seen before: a final answer the client keeps
 * retrying, and a reconnect loop that resets its own backoff because the server
 * let the socket in before closing it (38 sockets in 4s from one tab).
 *
 * Usage: npm test
 */

import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  CLOSE_ACCESS_REVOKED,
  CLOSE_SESSION_EXPIRED,
  CLOSE_TREE_UNAVAILABLE,
  STABLE_AFTER_MS,
  afterClose,
  afterTicketFailed,
} from './socketLifecycle'

test('a deleted tree, and a removed member, are told once and never retried', () => {
  assert.deepEqual(afterClose(CLOSE_TREE_UNAVAILABLE, 0, 60_000), { kind: 'gone' })
  assert.deepEqual(afterClose(CLOSE_ACCESS_REVOKED, 0, 60_000), { kind: 'removed' })
  // Final however briefly the socket was up, and however many tries it took.
  assert.deepEqual(afterClose(CLOSE_TREE_UNAVAILABLE, 7, 0), { kind: 'gone' })
})

test('an expired session comes straight back after a socket that stayed up', () => {
  const step = afterClose(CLOSE_SESSION_EXPIRED, 3, 3_600_000)
  assert.equal(step.kind, 'reconnect')
  assert.ok(step.kind === 'reconnect' && step.delayMs <= 250)
  assert.ok(step.kind === 'reconnect' && step.failures === 1)
})

test('a socket that is let in and closed straight away backs off rather than resetting', () => {
  let failures = 0
  const delays: number[] = []
  for (let i = 0; i < 8; i++) {
    const step = afterClose(1011, failures, 50)
    assert.equal(step.kind, 'reconnect')
    if (step.kind !== 'reconnect') return
    delays.push(step.delayMs)
    failures = step.failures
  }
  for (let i = 1; i < delays.length; i++) assert.ok(delays[i] >= delays[i - 1], `delay ${i} went down`)
  assert.equal(delays.at(-1), 10_000, 'it settles at the cap')
})

test('a socket that stayed up long enough starts the backoff over', () => {
  const step = afterClose(1006, 6, STABLE_AFTER_MS)
  assert.deepEqual(step, { kind: 'reconnect', delayMs: 250, failures: 1 })
})

test('the provider closing a quiet socket itself is retried', () => {
  assert.equal(afterClose(null, 0, 30_000).kind, 'reconnect')
})

test('no ticket for the tree is final; any other ticket failure is retried', () => {
  assert.deepEqual(afterTicketFailed(404, 0), { kind: 'gone' })
  assert.deepEqual(afterTicketFailed(503, 0), { kind: 'reconnect', delayMs: 250, failures: 1 })
  assert.deepEqual(afterTicketFailed(null, 1), { kind: 'reconnect', delayMs: 500, failures: 2 })
})
