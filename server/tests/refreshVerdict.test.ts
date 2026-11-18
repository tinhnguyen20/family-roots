import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { refreshVerdict } from '../src/lib/refreshVerdict.js'

const NOW = new Date('2026-12-01T12:00:00.000Z')
const GRACE = 30_000
const SESSION_END = new Date(NOW.getTime() + 60 * 60 * 1000)
/** A moment `ms` before NOW. */
const ago = (ms: number) => new Date(NOW.getTime() - ms)

describe('refreshVerdict', () => {
  it('renews a live token', () => {
    assert.equal(refreshVerdict({ expiresAt: SESSION_END, revokedAt: null }, 0, NOW, GRACE), 'renew')
  })

  it('refuses an unknown token', () => {
    assert.equal(refreshVerdict(null, 0, NOW, GRACE), 'refuse')
  })

  it('refuses a token at or past its session end, revoked or not', () => {
    assert.equal(refreshVerdict({ expiresAt: NOW, revokedAt: null }, 0, NOW, GRACE), 'refuse')
    assert.equal(refreshVerdict({ expiresAt: ago(1), revokedAt: ago(60_000) }, 1, NOW, GRACE), 'refuse')
  })

  it('treats a token rotated inside the grace window as a race', () => {
    assert.equal(refreshVerdict({ expiresAt: SESSION_END, revokedAt: ago(29_000) }, 1, NOW, GRACE), 'race')
  })

  it('treats a token rotated longer ago than the window as reuse', () => {
    assert.equal(refreshVerdict({ expiresAt: SESSION_END, revokedAt: ago(GRACE) }, 1, NOW, GRACE), 'reuse')
    assert.equal(refreshVerdict({ expiresAt: SESSION_END, revokedAt: ago(31_000) }, 1, NOW, GRACE), 'reuse')
  })

  it('refuses a revoked token whose session has nothing live left, however recent', () => {
    assert.equal(refreshVerdict({ expiresAt: SESSION_END, revokedAt: ago(1_000) }, 0, NOW, GRACE), 'refuse')
    assert.equal(refreshVerdict({ expiresAt: SESSION_END, revokedAt: ago(60_000) }, 0, NOW, GRACE), 'refuse')
  })
})
