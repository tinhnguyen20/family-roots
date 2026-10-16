/**
 * Sibling-group tests.
 *
 * anchorsOf is the grouping both the layout and the canvas run on, and junctionsOf
 * is the canvas's view of it: which groups earn a marker between the parents, and
 * which children hang off it. Both are pure functions of a FamilyGraph, so these
 * assert the shape of the result rather than pixel values.
 *
 * Usage: npm test
 */

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { anchorsOf, isLoweredUnion, junctionsOf, JUNCTION_PREFIX } from './anchors'
import { FamilyGraph } from './familyGraph'
import type { PersonNode, RelationEdge } from './types'

const person = (id: string): PersonNode => ({
  id,
  name: id,
  nicknames: [],
  birth: '',
  death: '',
  notes: '',
  photoUrl: '',
  sex: '',
  x: 0,
  y: 0,
})

let ids = 0
const parent = (from: string, to: string): RelationEdge => ({ id: `e${++ids}`, from, to, kind: 'parent' })
const union = (from: string, to: string, unionKind: 'marriage' | 'formerMarriage' = 'marriage'): RelationEdge => ({
  id: `u-${from}-${to}`,
  from,
  to,
  kind: 'union',
  unionKind,
})

/** A graph over exactly the people the edges name, plus any extras. */
function graphOf(edges: RelationEdge[], extra: string[] = []) {
  const people = new Set<string>(extra)
  for (const edge of edges) {
    people.add(edge.from)
    people.add(edge.to)
  }
  return new FamilyGraph([...people].map(person), edges)
}

const junctions = (edges: RelationEdge[], extra: string[] = []) => junctionsOf(graphOf(edges, extra))

test('a couple with children gets one junction carrying both children', () => {
  const [j, ...rest] = junctions([
    union('alice', 'bob'),
    parent('alice', 'ema'),
    parent('bob', 'ema'),
    parent('alice', 'fred'),
    parent('bob', 'fred'),
  ])

  assert.equal(rest.length, 0, 'one couple is one junction')
  assert.deepEqual(j.members, ['alice', 'bob'], 'members are id-sorted')
  assert.deepEqual(j.children.sort(), ['ema', 'fred'])
  assert.equal(j.unionKind, 'marriage')
})

test('a childless couple still gets a junction — the marker is the couple’s, not the children’s', () => {
  const [j] = junctions([union('alice', 'bob')])

  assert.deepEqual(j.members, ['alice', 'bob'])
  assert.deepEqual(j.children, [])
  assert.equal(j.unionKind, 'marriage')
})

test('a previously married couple carries its kind, so the marker can say so', () => {
  const [j] = junctions([union('alice', 'bob', 'formerMarriage')])

  assert.equal(j.unionKind, 'formerMarriage')
})

test('co-parents with no recorded union get a junction with no kind', () => {
  // Their children still fork from one point, but nothing implies a romance the
  // tree does not record: the canvas draws a neutral marker, not a heart.
  const [j, ...rest] = junctions([parent('alice', 'kid'), parent('bob', 'kid')])

  assert.equal(rest.length, 0)
  assert.deepEqual(j.members, ['alice', 'bob'])
  assert.deepEqual(j.children, ['kid'])
  assert.equal(j.unionKind, undefined)
})

test('a child with one recorded parent gets no junction', () => {
  // Nothing to sit between: the line runs straight from the parent.
  assert.deepEqual(junctions([parent('alice', 'kid')]), [])
})

test('a person in two unions gets a junction each, and the children do not cross', () => {
  const found = junctions([
    union('ann', 'bob'),
    union('ann', 'tyler'),
    parent('ann', 'cara'),
    parent('bob', 'cara'),
    parent('ann', 'dan'),
    parent('tyler', 'dan'),
  ])

  assert.equal(found.length, 2)
  const byPartner = new Map(found.map((j) => [j.members.find((m) => m !== 'ann'), j.children]))
  assert.deepEqual(byPartner.get('bob'), ['cara'])
  assert.deepEqual(byPartner.get('tyler'), ['dan'])
})

test('a union whose member the snapshot does not carry yields no junction', () => {
  // The graph drops the edge outright; the junction must not resurrect a person
  // the canvas has no box for.
  const graph = new FamilyGraph([person('alice')], [union('alice', 'ghost')])

  assert.deepEqual(junctionsOf(graph), [])
})

test('a junction id is stable, and can never be mistaken for a person', () => {
  const edges = [union('alice', 'bob'), parent('alice', 'kid'), parent('bob', 'kid')]

  const [first] = junctions(edges)
  const [again] = junctions(edges)

  assert.equal(first.id, again.id, 'React Flow keeps a node’s identity by id')
  assert.ok(first.id.startsWith(JUNCTION_PREFIX))
  assert.equal(graphOf(edges).person(first.id), undefined)
})

/**
 * A marriage drawn on the row reads fine when it is the only one either partner
 * has. Once a partner has another marriage too, the row would carry two heart
 * markers with lines running end to end through the same people, so every
 * marriage of a remarried person drops below the row instead.
 */
test('a couple who only ever married each other stays on the row', () => {
  const [j] = junctions([union('ann', 'bob')])

  assert.equal(isLoweredUnion(j, [j]), false)
})

test('every marriage of a remarried person drops, not only the extra one', () => {
  const found = junctions([union('ann', 'bob'), union('ann', 'tyler', 'formerMarriage')])

  for (const j of found) assert.equal(isLoweredUnion(j, found), true, `${j.id} should be lowered`)
})

test('a co-parent marker never drops, however many marriages either parent has', () => {
  const found = junctions([
    parent('ann', 'kid'),
    parent('bob', 'kid'),
    union('ann', 'tyler', 'formerMarriage'),
  ])

  const coparents = found.find((j) => j.unionKind === undefined)!
  assert.equal(isLoweredUnion(coparents, found), false)
})

test('a person’s own two marriages lower each other, even a couple who share neither', () => {
  // AA—A—B—BB: A and B are each other's only shared marriage, but both are
  // separately remarried, so all three unions drop.
  const found = junctions([
    union('A', 'B'),
    union('A', 'AA', 'formerMarriage'),
    union('B', 'BB', 'formerMarriage'),
  ])

  for (const j of found) assert.equal(isLoweredUnion(j, found), true, `${j.id} should be lowered`)
})

test('a child of a couple is anchored on the union, not on the bare parent pair', () => {
  // The two keys would otherwise both appear and draw two markers on one couple.
  const keys = [...anchorsOf(graphOf([union('alice', 'bob'), parent('alice', 'kid'), parent('bob', 'kid')])).keys()]

  assert.deepEqual(keys, ['union:u-alice-bob'])
})
