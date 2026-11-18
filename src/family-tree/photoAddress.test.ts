/**
 * Photo address tests.
 *
 * A person's photo field comes out of the live document, which is not a trust
 * boundary: it holds whatever was written before the address rule existed and
 * whatever the socket accepted. So these pin what is let through, which is one
 * shape naming one tree, and that everything else reads as no photo.
 *
 * Usage: npm test
 */

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { photoAddressFor } from './photoAddress'

const TREE = 'tree_1'

test("an address in the tree being viewed is that person's photo", () => {
  assert.equal(photoAddressFor('/trees/tree_1/photos/abc-DEF_123', TREE), '/trees/tree_1/photos/abc-DEF_123')
  const longest = 'p'.repeat(64)
  const longTree = 't'.repeat(64)
  assert.equal(photoAddressFor(`/trees/${longTree}/photos/${longest}`, longTree), `/trees/${longTree}/photos/${longest}`)
})

test('anything else is no photo', () => {
  const refused: [unknown, string][] = [
    // Another tree's photo: one tree's people never draw another's.
    ['/trees/tree_2/photos/abc', 'another tree'],
    // What the field held before addresses: a free-text link anywhere.
    ['https://example.com/me.jpg', 'a full URL'],
    ['http://localhost:4000/api/trees/tree_1/photos/abc', 'a full URL to our own API'],
    ['//example.com/trees/tree_1/photos/abc', 'a scheme-relative URL'],
    ['/api/trees/tree_1/photos/abc', 'the API prefix included'],
    ['trees/tree_1/photos/abc', 'no leading slash'],
    ['/trees/tree_1/photos/abc/', 'a trailing slash'],
    ['/trees/tree_1/photos/abc?x=1', 'a query'],
    ['/trees/tree_1/photos/abc#x', 'a fragment'],
    ['/trees/tree_1/photos/a.b', 'a dot in the id'],
    ['/trees/tree_1/photos/../photos/abc', 'a climb'],
    ['/trees/tree_1/photos/%2e%2e', 'an escaped climb'],
    ['/trees/tree_1/photos/', 'no photo id'],
    [`/trees/tree_1/photos/${'p'.repeat(65)}`, 'an id over 64 characters'],
    ['/trees/tree_1/photos/abc\n', 'a trailing newline'],
    [' /trees/tree_1/photos/abc', 'a leading space'],
    ['/trees/tree_1/pictures/abc', 'a different collection'],
    ['data:image/png;base64,AAAA', 'a data URL'],
    ['javascript:alert(1)', 'a script URL'],
    ['', 'empty'],
    [null, 'null'],
    [undefined, 'undefined'],
    [42, 'a number'],
    [{ toString: () => '/trees/tree_1/photos/abc' }, 'an object that prints as an address'],
  ]
  for (const [value, why] of refused) {
    assert.equal(photoAddressFor(value, TREE), null, why)
  }
})

test('a tree id that is not an id matches nothing', () => {
  // The tree being viewed comes from the route, so it is not trusted to be an
  // id either: a pattern in it must not widen what is accepted.
  assert.equal(photoAddressFor('/trees/tree_1/photos/abc', 'tree_.'), null)
  assert.equal(photoAddressFor('/trees//photos/abc', ''), null)
})
