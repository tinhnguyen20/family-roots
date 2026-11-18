/**
 * The per-person upload limit's decision (docs/specs/person-photos.md, "Limits"):
 * 30 stored photos in any 15 minutes, counted from the Photo table. The route reads
 * the uploader's most recent photos inside the window; this decides whether one more
 * may be stored, and if not, how long until it may.
 *
 * Usage: npm test
 */

import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { uploadAllowance } from '../src/photos/uploadAllowance.js'

const LIMIT = { perWindow: 3, windowMs: 15 * 60 * 1000 }
const NOW = new Date('2026-11-18T12:00:00.000Z')
const at = (iso: string) => new Date(`2026-11-18T${iso}Z`)

describe('the upload allowance', () => {
  it('allows an upload when nothing was stored in the window', () => {
    assert.deepEqual(uploadAllowance([], { ...LIMIT, now: NOW }), { allowed: true })
  })

  it('allows an upload while fewer than the limit were stored in the window', () => {
    const recent = [at('11:59:00.000'), at('11:58:00.000')]
    assert.deepEqual(uploadAllowance(recent, { ...LIMIT, now: NOW }), { allowed: true })
  })

  it('refuses at the limit, until the oldest upload that counts leaves the window', () => {
    // Newest first. 11:50 leaves the 15-minute window at 12:05, five minutes from now.
    const recent = [at('11:59:00.000'), at('11:55:00.000'), at('11:50:00.000')]
    assert.deepEqual(uploadAllowance(recent, { ...LIMIT, now: NOW }), { allowed: false, retryAfterSeconds: 300 })
  })

  it('rounds the wait up to a whole second', () => {
    const recent = [at('11:59:00.000'), at('11:55:00.000'), at('11:45:00.400')]
    assert.deepEqual(uploadAllowance(recent, { ...LIMIT, now: NOW }), { allowed: false, retryAfterSeconds: 1 })
  })

  it('never asks for a wait of less than a second', () => {
    const recent = [at('11:59:00.000'), at('11:55:00.000'), at('11:45:00.000')]
    assert.deepEqual(uploadAllowance(recent, { ...LIMIT, now: NOW }), { allowed: false, retryAfterSeconds: 1 })
  })

  it('counts from the limit-th newest, when more than the limit were read', () => {
    // A race between instances can store one or two over; the wait is until the
    // count is back under the limit, i.e. until the third newest leaves.
    const recent = [at('11:59:00.000'), at('11:58:00.000'), at('11:52:00.000'), at('11:46:00.000')]
    assert.deepEqual(uploadAllowance(recent, { ...LIMIT, now: NOW }), { allowed: false, retryAfterSeconds: 420 })
  })

  it('refuses everything when the limit is nought', () => {
    const verdict = uploadAllowance([], { perWindow: 0, windowMs: LIMIT.windowMs, now: NOW })
    assert.equal(verdict.allowed, false)
  })
})
