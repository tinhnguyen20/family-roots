/**
 * Generation guide line tests.
 *
 * generationsOf and guideLinesOf are pure functions of a FamilyGraph / a people list, so
 * these assert their shape the way layout.test.ts does for autoLayout: who lands at which
 * generation, and where the resulting grid lines sit.
 *
 * Usage: npm test
 */

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { FamilyGraph } from './familyGraph'
import { autoLayout } from './layout'
import { GENERATION_GAP, generationsOf, guideLinesOf, snapY } from './generationGuides'
import { NODE_H } from './types'
import type { PersonNode, RelationEdge } from './types'

const person = (id: string, x = 0, y = 0): PersonNode => ({
  id,
  name: id,
  nicknames: [],
  birth: '',
  death: '',
  notes: '',
  photoUrl: '',
  sex: '',
  x,
  y,
})

let ids = 0
const parent = (from: string, to: string): RelationEdge => ({ id: `e${++ids}`, from, to, kind: 'parent' })
const union = (a: string, b: string): RelationEdge => ({
  id: `u${++ids}`,
  from: a,
  to: b,
  kind: 'union',
  unionKind: 'marriage',
})

function graphOf(edges: RelationEdge[], extra: string[] = []) {
  const people = new Set<string>(extra)
  for (const edge of edges) {
    people.add(edge.from)
    people.add(edge.to)
  }
  return new FamilyGraph([...people].map((id) => person(id)), edges)
}

test('generationsOf: a person with no recorded parents is generation 0', () => {
  const gens = generationsOf(graphOf([], ['solo']))
  assert.equal(gens.get('solo'), 0)
})

test('generationsOf: a chain of parentage counts down one per link', () => {
  const gens = generationsOf(graphOf([parent('alice', 'bob'), parent('bob', 'carl')]))
  assert.equal(gens.get('alice'), 0)
  assert.equal(gens.get('bob'), 1)
  assert.equal(gens.get('carl'), 2)
})

test('generationsOf: a child with two parents takes the deeper parent\'s generation', () => {
  const gens = generationsOf(
    graphOf([parent('grandpa', 'mama'), parent('mama', 'kid'), parent('papa', 'kid')]),
  )
  // papa has no recorded parents of his own, but co-parenting kid with mama draws him
  // on her row, not grandpa's — autoLayout pulls a person with nothing else
  // constraining them onto their deepest co-parent's rank. kid still sits one below
  // that shared row, not two.
  assert.equal(gens.get('grandpa'), 0)
  assert.equal(gens.get('mama'), 1)
  assert.equal(gens.get('papa'), 1)
  assert.equal(gens.get('kid'), 2)
})

test('generationsOf: a person with no recorded parents is pulled onto a deeper co-parent\'s row, and that pull reaches their other children too', () => {
  // papa (no recorded parents) co-parents kid with mama, one generation below grandpa —
  // that draws papa onto mama's row. papa also has kid2 with other (who also has no
  // recorded parents); kid2 must land one below papa's *actual* row, not one below
  // papa's naive ancestor-chain generation of 0.
  const gens = generationsOf(
    graphOf([
      parent('grandpa', 'mama'),
      parent('mama', 'kid'),
      parent('papa', 'kid'),
      parent('papa', 'kid2'),
      parent('other', 'kid2'),
    ]),
  )
  assert.equal(gens.get('papa'), 1)
  assert.equal(gens.get('other'), 1)
  assert.equal(gens.get('kid2'), 2)
})

test('generationsOf: disconnected branches each root at their own generation 0', () => {
  const gens = generationsOf(graphOf([parent('alice', 'bob')], ['stranger']))
  assert.equal(gens.get('alice'), 0)
  assert.equal(gens.get('bob'), 1)
  assert.equal(gens.get('stranger'), 0)
})

test('generationsOf: a cycle in the data terminates instead of hanging', () => {
  // What a mutual "parent" cycle resolves to is arbitrary — this is invalid data, not
  // a shape the app can produce — the only real requirement is that it terminates
  // with a finite, non-negative answer for both instead of recursing forever.
  const gens = generationsOf(graphOf([parent('a', 'b'), parent('b', 'a')]))
  assert.ok(Number.isFinite(gens.get('a')) && (gens.get('a') ?? -1) >= 0)
  assert.ok(Number.isFinite(gens.get('b')) && (gens.get('b') ?? -1) >= 0)
})

test('guideLinesOf: the deepest generation still gets a line when it is only reached through a co-parent pulled onto a deeper row', () => {
  // Reproduces the reported bug end to end. papa (no recorded parents) marries mama,
  // one generation below grandpa — that draws papa onto mama's row. papa also
  // co-parents kid2 with other (also parentless): kid2 must land one row below papa's
  // *actual* row, and — since kid2 is the deepest generation in this tree — that row
  // must still get a line, even though nothing here has kid2's naive ancestor-chain
  // generation of 1. (papa+mama have no child of their own: one would land at the same
  // true depth as kid2 and mask the bug by giving that row a line for an unrelated
  // reason.)
  const graph = graphOf([
    parent('grandpa', 'mama'),
    union('papa', 'mama'),
    parent('papa', 'kid2'),
    parent('other', 'kid2'),
  ])
  const gens = generationsOf(graph)
  const placed = autoLayout(graph)
  const laidOut = Object.entries(placed).map(([id, at]) => person(id, at.x, at.y))

  const lines = guideLinesOf(laidOut, gens)
  const kid2Center = placed['kid2'].y + NODE_H / 2
  assert.ok(
    lines.some((line) => line.y === kid2Center),
    `expected a line through kid2's actual row (y=${kid2Center}); got ${JSON.stringify(lines)}`,
  )
})

test('guideLinesOf: one line per generation present, evenly spaced by GENERATION_GAP', () => {
  const people = [person('alice', 0, 40), person('bob', 200, 40 + GENERATION_GAP)]
  const gens = new Map([['alice', 0], ['bob', 1]])
  const lines = guideLinesOf(people, gens)

  assert.equal(lines.length, 2)
  const [g0, g1] = [...lines].sort((a, b) => a.generation - b.generation)
  assert.equal(g0.generation, 0)
  assert.equal(g1.generation, 1)
  assert.equal(g1.y - g0.y, GENERATION_GAP)
})

test('guideLinesOf: anchored at the vertical center of the topmost generation-0 person', () => {
  const people = [person('a', 0, 40), person('b', 0, 100)]
  const gens = new Map([['a', 0], ['b', 0]])
  const [line] = guideLinesOf(people, gens)

  assert.equal(line.y, 40 + NODE_H / 2, 'min-y person sets the anchor, not an average of the two')
})

test('guideLinesOf: a generation with nobody in it produces no line', () => {
  const people = [person('a', 0, 40)]
  const gens = new Map([['a', 0]])
  const lines = guideLinesOf(people, gens)
  assert.equal(lines.length, 1)
})

test('guideLinesOf: no people means no lines', () => {
  assert.deepEqual(guideLinesOf([], new Map()), [])
})

test('snapY: within threshold snaps so the node is centered on the line', () => {
  const lines = [{ generation: 0, y: 100 }]
  const snapped = snapY(100 - NODE_H / 2 + 5, lines, 24)
  assert.equal(snapped, 100 - NODE_H / 2)
})

test('snapY: outside threshold is left unchanged', () => {
  const lines = [{ generation: 0, y: 100 }]
  const y = 300
  assert.equal(snapY(y, lines, 24), y)
})

test('snapY: picks the nearest of several lines', () => {
  const lines = [
    { generation: 0, y: 0 },
    { generation: 1, y: 160 },
    { generation: 2, y: 320 },
  ]
  const near160 = 160 - NODE_H / 2 + 3
  assert.equal(snapY(near160, lines, 24), 160 - NODE_H / 2)
})

test('snapY: no lines is a no-op', () => {
  assert.equal(snapY(42, [], 24), 42)
})
