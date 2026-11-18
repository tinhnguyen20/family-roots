/**
 * The shape a person's photo field may take (spec: docs/specs/person-photos.md,
 * "Create and update a person", "The photo address", "Closing the existing hole").
 *
 * Shapes only. That the address names the tree being written and a photo that
 * exists in it is the route's check, against the database, and is pinned by
 * the photo routes' integration script.
 *
 * Usage: npm test
 */

import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { createPersonSchema, parsePhotoAddress, updatePersonSchema } from '../src/lib/validation.js'

const ID_64 = 'a'.repeat(64)
const ID_65 = 'a'.repeat(65)

const ACCEPTED = [
  '',
  '/trees/t1/photos/p1',
  '/trees/cmhx0abc123/photos/V1StGXR8_Z5jdHi6B-myT',
  `/trees/${ID_64}/photos/${ID_64}`,
]

const REFUSED: [value: string, why: string][] = [
  ['https://evil.example/face.jpg', 'a full URL'],
  ['//evil.example/trees/t1/photos/p1', 'a protocol-relative URL'],
  ['http://localhost:4000/trees/t1/photos/p1', 'an address with a host'],
  ['/api/trees/t1/photos/p1', 'the API prefix'],
  ['trees/t1/photos/p1', 'no leading slash'],
  ['/trees/t1/photos/p1/', 'a trailing slash'],
  ['/trees/t1/photos/p1?size=big', 'a query'],
  ['/trees/t1/photos/p1#x', 'a fragment'],
  ['/trees/t1/photos/p1\n', 'a trailing newline'],
  ['/trees/t1/photos/', 'no photo id'],
  ['/trees//photos/p1', 'no tree id'],
  ['/trees/t1/photos/p.1', 'a dot in an id'],
  ['/trees/t1/photos/../p1', 'a path step'],
  ['/trees/t 1/photos/p1', 'a space in an id'],
  [`/trees/t1/photos/${ID_65}`, 'an id over 64 characters'],
  [`/trees/${ID_65}/photos/p1`, 'a tree id over 64 characters'],
  ['/trees/t1/pictures/p1', 'another collection'],
  ['data:image/png;base64,iVBORw0KGgo=', 'a data URL'],
  ['javascript:alert(1)', 'a script URL'],
  [' ', 'a space'],
]

describe('the photo field', () => {
  for (const value of ACCEPTED) {
    it(`accepts ${JSON.stringify(value)} on create and on update`, () => {
      assert.equal(createPersonSchema.parse({ photoUrl: value }).photoUrl, value)
      assert.equal(updatePersonSchema.parse({ photoUrl: value }).photoUrl, value)
    })
  }

  for (const [value, why] of REFUSED) {
    it(`refuses ${why} on create and on update`, () => {
      assert.equal(createPersonSchema.safeParse({ photoUrl: value }).success, false)
      assert.equal(updatePersonSchema.safeParse({ photoUrl: value }).success, false)
    })
  }

  it('still defaults to no photo on create', () => {
    assert.equal(createPersonSchema.parse({}).photoUrl, '')
  })
})

describe('reading a photo address', () => {
  it('names the tree and the photo', () => {
    assert.deepEqual(parsePhotoAddress('/trees/t1/photos/p1'), { treeId: 't1', photoId: 'p1' })
  })

  it('answers null for no photo and for anything not an address', () => {
    assert.equal(parsePhotoAddress(''), null)
    for (const [value] of REFUSED) assert.equal(parsePhotoAddress(value), null, value)
  })
})
