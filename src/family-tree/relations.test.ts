/**
 * Partnership vocabulary tests.
 *
 * normalizeEdge is the single ingress for edges, so what it accepts is what the
 * rest of the app is allowed to assume. Every compatibility shape is pinned
 * here: the pre-union `spouse` spelling still sitting in persisted Y.Doc blobs,
 * a kind retired from the vocabulary, and a kind from a client newer than this one.
 *
 * Usage: npm test
 */

import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  DEFAULT_UNION_KIND,
  UNION_KINDS,
  UNION_KIND_LIST,
  normalizeEdge,
  unionKindOf,
} from './relations'

test('a parent edge normalizes to parentage and carries no union fields', () => {
  const edge = normalizeEdge({ id: 'e1', from: 'p1', to: 'p2', kind: 'parent' })

  assert.deepEqual(edge, { id: 'e1', kind: 'parent', from: 'p1', to: 'p2' })
})

test('the pre-union spouse spelling normalizes to a marriage', () => {
  const edge = normalizeEdge({ id: 'e1', from: 'p1', to: 'p2', kind: 'spouse' })

  assert.deepEqual(edge, { id: 'e1', kind: 'union', from: 'p1', to: 'p2', unionKind: 'marriage' })
})

test('a union keeps its kind and any dates it was given', () => {
  const edge = normalizeEdge({
    id: 'e1',
    from: 'p1',
    to: 'p2',
    kind: 'union',
    unionKind: 'formerMarriage',
    since: '1962',
    until: '1981',
  })

  assert.deepEqual(edge, {
    id: 'e1',
    kind: 'union',
    from: 'p1',
    to: 'p2',
    unionKind: 'formerMarriage',
    since: '1962',
    until: '1981',
  })
})

test('null dates are dropped rather than carried as null', () => {
  const edge = normalizeEdge({ id: 'e1', from: 'p1', to: 'p2', kind: 'union', since: null, until: null })

  assert.equal('since' in edge, false)
  assert.equal('until' in edge, false)
})

test('a retired kind degrades to a marriage rather than blanking the relationship', () => {
  // `partnership` and `engagement` were dropped from the vocabulary, but edges
  // written before that still say so in persisted Y.Doc blobs and in Postgres.
  for (const retired of ['partnership', 'engagement']) {
    const edge = normalizeEdge({ id: 'e1', from: 'p1', to: 'p2', kind: 'union', unionKind: retired })

    assert.equal(edge.kind === 'union' && edge.unionKind, 'marriage', `${retired} blanked out`)
  }
})

test('a kind from a newer client degrades instead of blanking the relationship', () => {
  const edge = normalizeEdge({ id: 'e1', from: 'p1', to: 'p2', kind: 'union', unionKind: 'handfasting' })

  assert.equal(edge.kind === 'union' && edge.unionKind, DEFAULT_UNION_KIND)
})

test('unionKindOf accepts what it knows and defaults everything else', () => {
  assert.equal(unionKindOf('formerMarriage'), 'formerMarriage')
  assert.equal(unionKindOf('handfasting'), DEFAULT_UNION_KIND)
  assert.equal(unionKindOf(undefined), DEFAULT_UNION_KIND)
  assert.equal(unionKindOf(null), DEFAULT_UNION_KIND)
  assert.equal(unionKindOf(''), DEFAULT_UNION_KIND)
})

test('a name off Object.prototype is not mistaken for a kind', () => {
  // `raw in UNION_KINDS` used to accept these, and describeKinship then threw.
  for (const inherited of ['toString', 'constructor', 'hasOwnProperty', '__proto__']) {
    assert.equal(unionKindOf(inherited), DEFAULT_UNION_KIND, `${inherited} slipped through`)
  }
})

test('every registered kind is offered by the picker and describes itself', () => {
  assert.deepEqual(UNION_KIND_LIST, Object.keys(UNION_KINDS))
  assert.ok(UNION_KIND_LIST.includes(DEFAULT_UNION_KIND))

  for (const kind of UNION_KIND_LIST) {
    const entry = UNION_KINDS[kind]
    assert.ok(entry.label.length > 0, `${kind} needs a label`)
    assert.ok(entry.short.length > 0, `${kind} needs a canvas label`)
    assert.ok(entry.phrase.length > 0, `${kind} needs the words a person's entry puts before the partner`)
    assert.equal(unionKindOf(kind), kind, `${kind} must survive a round trip`)
  }
})
