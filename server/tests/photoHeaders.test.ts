/**
 * The headers a photo read answers with (docs/specs/person-photos.md, "API
 * contracts", "Read a photo"). Written out in full: the set is the contract, so an
 * extra header is as much a change as a missing one.
 *
 * Usage: npm test
 */

import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { PHOTO_HEADERS, PHOTO_REFUSAL_HEADERS } from '../src/photos/headers.js'

describe('the photo read headers', () => {
  it('serve a photo as a JPEG and nothing else, cached privately for good', () => {
    assert.deepEqual(PHOTO_HEADERS, {
      'Content-Type': 'image/jpeg',
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': "default-src 'none'; sandbox",
      'Content-Disposition': 'inline',
      'Cache-Control': 'private, max-age=31536000, immutable',
    })
  })

  it('never vary by Authorization, and offer nothing to revalidate', () => {
    const names = Object.keys(PHOTO_HEADERS).map((name) => name.toLowerCase())
    assert.ok(!names.includes('vary'))
    assert.ok(!names.includes('etag'))
    assert.ok(!names.includes('last-modified'))
  })

  it('keep a refusal out of every cache', () => {
    assert.deepEqual(PHOTO_REFUSAL_HEADERS, { 'Cache-Control': 'no-store' })
  })
})
