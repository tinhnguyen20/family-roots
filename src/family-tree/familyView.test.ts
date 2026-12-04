/**
 * Family view tests.
 *
 * Pure: a FamilyGraph built from two arrays, a family in it, and the two
 * switches. What is asked is who is lit, who is drawn where on this screen
 * instead of where they stand, who is put out of sight, which lines are left
 * out, and what box the canvas frames. No React, no canvas, no server.
 *
 * Usage: npm test
 */

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { junctionsOf } from './anchors'
import { familyBox, familyById, familyMembers, type Family } from './families'
import { FamilyGraph } from './familyGraph'
import { familyViewOf, leftOutOf, SWITCHES_OFF, switchedInWords, type FamilyView } from './familyView'
import { toFlowEdges } from './flowEdges'
import { NODE_H, NODE_W } from './types'
import type { PersonNode, RelationEdge } from './types'
import type { UnionKind } from './relations'

const person = (id: string, x = 0, y = 0, name = id[0].toUpperCase() + id.slice(1)): PersonNode => ({
  id,
  name,
  nicknames: [],
  birth: '',
  death: '',
  notes: '',
  photoUrl: '',
  sex: '',
  x,
  y,
})

let edgeId = 0
const parentOf = (from: string, to: string): RelationEdge => ({ id: `p${edgeId++}`, from, to, kind: 'parent' })
const unionOf = (from: string, to: string, unionKind: UnionKind = 'marriage'): RelationEdge => ({
  id: `u${edgeId++}`,
  from,
  to,
  kind: 'union',
  unionKind,
})
const childrenOf = (a: string, b: string, ...children: string[]): RelationEdge[] =>
  children.flatMap((child) => [parentOf(a, child), parentOf(b, child)])

const GRANDPARENTS = { grandparents: true, partners: false }
const PARTNERS = { grandparents: false, partners: true }

/**
 * Mona and Dave with Kim and Sara. Mona's parents, Gma and Gpa, stand far to
 * the left over her brother and sister; Dave's, Pia and Paul, stand off to the
 * right. Nobody is anywhere near the row above the family.
 *
 *   Gma══Gpa                                         Pia══Paul
 *     ┌──┴─────┬──────────────────────────┐            │
 *   Aunt     Uncle                       Mona════════Dave
 *                                                 ┌───┴───┐
 *                                                Kim     Sara
 */
const PEOPLE: PersonNode[] = [
  person('gma', 0, 0),
  person('gpa', 190, 0),
  person('pia', 1400, 0),
  person('paul', 1590, 0),
  person('aunt', 0, 200),
  person('uncle', 200, 200),
  person('mona', 1000, 200),
  person('dave', 1200, 200),
  person('kim', 1000, 400),
  person('sara', 1200, 400),
]

const EDGES: RelationEdge[] = [
  unionOf('gma', 'gpa'),
  unionOf('pia', 'paul'),
  unionOf('mona', 'dave'),
  ...childrenOf('gma', 'gpa', 'aunt', 'uncle', 'mona'),
  ...childrenOf('pia', 'paul', 'dave'),
  ...childrenOf('mona', 'dave', 'kim', 'sara'),
]

function setUp(people = PEOPLE, edges = EDGES) {
  const graph = new FamilyGraph(people, edges)
  return { graph, family: familyOf(graph, 'kim') }
}

/** The family a child is in, by id spelling, so a test can name it. */
function familyOf(graph: FamilyGraph, childId: string): Family {
  const id = [...graph.parentsOf(childId)].sort().join('+')
  const family = familyById(graph, id)
  assert.ok(family, `no family over ${childId}`)
  return family
}

const centreOf = (x: number) => x + NODE_W / 2
const sorted = (ids: Iterable<string>) => [...ids].sort()

function drawnBoxes(view: FamilyView) {
  return [...view.drawnAt.entries()].map(([id, at]) => ({ id, x: at.x, y: at.y, right: at.x + NODE_W, bottom: at.y + NODE_H }))
}

test('with both switches off the view is the family and nothing more', () => {
  const { graph, family } = setUp()
  const view = familyViewOf(graph, family, SWITCHES_OFF)

  assert.deepEqual(sorted(view.lit), sorted(familyMembers(family)))
  assert.equal(view.drawnAt.size, 0)
  assert.equal(view.hidden.size, 0)
  assert.deepEqual(view.box, familyBox(graph, family))
  assert.deepEqual(view.grandparents, [])
  assert.deepEqual(view.partners, [])
})

test("both parents' parents are drawn in the row above, over their own child, and apart", () => {
  const { graph, family } = setUp()
  const view = familyViewOf(graph, family, GRANDPARENTS)

  assert.deepEqual(sorted(view.lit), sorted([...familyMembers(family), 'gma', 'gpa', 'pia', 'paul']))
  assert.deepEqual(view.grandparents, [['gma', 'gpa'], ['pia', 'paul']])

  // One generation above the parents, as far as the parents stand above their children.
  for (const at of view.drawnAt.values()) assert.equal(at.y, 0)

  const boxes = drawnBoxes(view)
  for (const a of boxes) {
    for (const b of boxes) {
      if (a.id === b.id) continue
      assert.ok(a.right <= b.x || b.right <= a.x, `${a.id} is drawn on ${b.id}`)
    }
  }

  // Each couple's midpoint is as near its child's centre as the other couple
  // allows, and the two give way to each other evenly.
  const mid = (a: string, b: string) => (view.drawnAt.get(a)!.x + view.drawnAt.get(b)!.x + NODE_W) / 2
  const monaShift = centreOf(1000) - mid('gma', 'gpa')
  const daveShift = mid('pia', 'paul') - centreOf(1200)
  assert.ok(monaShift > 0, "Mona's parents give way to the left")
  assert.equal(monaShift, daveShift)
  assert.ok(view.drawnAt.get('gpa')!.x < view.drawnAt.get('pia')!.x)
})

test('a lone recorded grandparent is drawn alone over their child, and a parent with none gets nothing', () => {
  const people = [person('nan', 0, 0), person('mum', 600, 200), person('dad', 800, 200), person('kid', 700, 400)]
  const edges = [unionOf('mum', 'dad'), parentOf('nan', 'mum'), ...childrenOf('mum', 'dad', 'kid')]
  const graph = new FamilyGraph(people, edges)
  const view = familyViewOf(graph, familyOf(graph, 'kid'), GRANDPARENTS)

  assert.deepEqual(view.grandparents, [['nan']])
  assert.deepEqual(view.drawnAt.get('nan'), { x: 600, y: 0 })
  assert.deepEqual(sorted(view.lit), ['dad', 'kid', 'mum', 'nan'])
})

test('nobody recorded above the parents brings nobody in', () => {
  const graph = new FamilyGraph(
    [person('mum', 0, 200), person('dad', 200, 200), person('kid', 100, 400)],
    [unionOf('mum', 'dad'), ...childrenOf('mum', 'dad', 'kid')],
  )
  const family = familyOf(graph, 'kid')
  const view = familyViewOf(graph, family, GRANDPARENTS)

  assert.deepEqual(view.grandparents, [])
  assert.equal(view.drawnAt.size, 0)
  assert.deepEqual(view.box, familyBox(graph, family))
})

test('grandparents already standing in the row above, over the family, stay where they are', () => {
  const people = PEOPLE.map((p) => (p.id === 'pia' ? { ...p, x: 1100 } : p.id === 'paul' ? { ...p, x: 1250 } : p))
  const { graph, family } = setUp(people)
  const view = familyViewOf(graph, family, GRANDPARENTS)

  assert.ok(view.lit.has('pia') && view.lit.has('paul'))
  assert.ok(!view.drawnAt.has('pia') && !view.drawnAt.has('paul'))
  // Mona's side gives way to them in full, since they are not moving.
  assert.ok(view.drawnAt.get('gpa')!.x + NODE_W <= 1100)
})

test("the drawn-up couple's lines to anyone but their child are left out, and so are lines to their own parents", () => {
  const people = [...PEOPLE, person('greatGran', -300, -200)]
  const edges = [...EDGES, parentOf('greatGran', 'gma')]
  const { graph, family } = setUp(people, edges)
  const view = familyViewOf(graph, family, GRANDPARENTS)
  const junctions = junctionsOf(graph)
  const lines = toFlowEdges(edges, junctions, people)
  const { lines: out, markers } = leftOutOf(view, junctions, lines)

  const couple = junctions.find((j) => j.members.includes('gma'))!
  assert.ok(out.has(`${couple.id}->aunt`))
  assert.ok(out.has(`${couple.id}->uncle`))
  assert.ok(!out.has(`${couple.id}->mona`), 'the line down to Mona stays')
  assert.ok(![...out].some((id) => id.startsWith(`${EDGES[0].id}:`)), "the couple's own line stays")
  const toGreatGran = edges.find((e) => e.from === 'greatGran')!
  assert.ok(out.has(toGreatGran.id))
  assert.ok(!markers.has(couple.id))

  // Nobody's line is touched with the switch off.
  const off = leftOutOf(familyViewOf(graph, family, SWITCHES_OFF), junctions, lines)
  assert.equal(off.lines.size + off.markers.size, 0)
})

test('a marker between a drawn-up grandparent and an unlit partner is left out with its lines', () => {
  const people = [...PEOPLE, person('ex', -400, 0), person('half', -400, 200)]
  const edges = [...EDGES, unionOf('gpa', 'ex', 'formerMarriage'), ...childrenOf('gpa', 'ex', 'half')]
  const { graph, family } = setUp(people, edges)
  const view = familyViewOf(graph, family, GRANDPARENTS)
  const junctions = junctionsOf(graph)
  const { markers, lines } = leftOutOf(view, junctions, toFlowEdges(edges, junctions, people))

  const exMarker = junctions.find((j) => j.members.includes('ex'))!
  assert.ok(markers.has(exMarker.id))
  assert.ok(lines.has(`${exMarker.id}->half`))
})

test('a faded person a drawn-up box would sit on is hidden, and nobody lit ever is', () => {
  const { graph: plain, family: plainFamily } = setUp()
  const spot = familyViewOf(plain, plainFamily, GRANDPARENTS).drawnAt.get('gma')!

  const people = [...PEOPLE, person('stranger', spot.x + 20, spot.y + 10)]
  const { graph, family } = setUp(people)
  const view = familyViewOf(graph, family, GRANDPARENTS)

  assert.deepEqual(sorted(view.hidden), ['stranger'])
  for (const id of view.lit) assert.ok(!view.hidden.has(id))

  const junctions = junctionsOf(graph)
  assert.equal(leftOutOf(view, junctions, []).markers.size, 0)
})

test("the children's current partners are lit where they stand; former ones and the parents' others are not", () => {
  const people = [...PEOPLE, person('ken', 800, 400), person('sam', 1400, 400), person('daveEx', 1500, 200)]
  const edges = [...EDGES, unionOf('kim', 'ken'), unionOf('sara', 'sam', 'formerMarriage'), unionOf('dave', 'daveEx')]
  const { graph, family } = setUp(people, edges)
  const view = familyViewOf(graph, family, PARTNERS)

  assert.deepEqual(view.partners, ['ken'])
  assert.deepEqual(sorted(view.lit), sorted([...familyMembers(family), 'ken']))
  assert.equal(view.drawnAt.size, 0)
  // The frame widens to Ken where he stands.
  assert.equal(view.box.x, 800)
})

test('a child with no partner adds nobody', () => {
  const { graph, family } = setUp()
  assert.deepEqual(familyViewOf(graph, family, PARTNERS).partners, [])
})

test('the box holds everyone lit as drawn, not where they are saved', () => {
  const { graph, family } = setUp()
  const view = familyViewOf(graph, family, GRANDPARENTS)
  const xs = [...view.drawnAt.values()].map((at) => at.x)

  assert.equal(view.box.y, 0)
  assert.equal(view.box.x, Math.min(1000, ...xs))
  assert.equal(view.box.x + view.box.width, Math.max(1200, ...xs) + NODE_W)
  assert.equal(view.box.y + view.box.height, 400 + NODE_H)
  // Gma's saved place at the far left is nowhere in it.
  assert.ok(view.box.x > 0)
})

test('a family reached by going up gets its own parents’ parents', () => {
  const people = [...PEOPLE, person('ggma', -200, -200), person('ggpa', -10, -200)]
  const edges = [...EDGES, unionOf('ggma', 'ggpa'), ...childrenOf('ggma', 'ggpa', 'gma')]
  const { graph } = setUp(people, edges)
  const above = familyOf(graph, 'mona')
  const view = familyViewOf(graph, above, GRANDPARENTS)

  assert.deepEqual(view.grandparents, [['ggma', 'ggpa']])
  for (const at of view.drawnAt.values()) assert.equal(at.y, -200)
})

test('what a switch did, in words', () => {
  const people = [...PEOPLE, person('ken', 800, 400)]
  const edges = [...EDGES, unionOf('kim', 'ken')]
  const { graph, family } = setUp(people, edges)
  const both = familyViewOf(graph, family, { grandparents: true, partners: true })

  assert.equal(switchedInWords(graph, both, 'grandparents', true), 'Grandparents: Gma and Gpa, Pia and Paul')
  assert.equal(switchedInWords(graph, both, 'partners', true), 'Partners: Ken')
  assert.equal(switchedInWords(graph, both, 'partners', false), 'Partners put away')

  const none = { grandparents: [], partners: [] }
  assert.equal(switchedInWords(graph, none, 'grandparents', true), 'No grandparents recorded')
  assert.equal(switchedInWords(graph, none, 'partners', true), 'No partners recorded')
})

const WIDE_KIDS = ['a', 'b', 'c', 'd', 'e']
const wide = (extra: RelationEdge[] = [], others: PersonNode[] = []) => {
  const people = [person('mum', 300, 0), person('dad', 500, 0), ...WIDE_KIDS.map((id, i) => person(id, i * 200, 200)), ...others]
  const graph = new FamilyGraph(people, [unionOf('mum', 'dad'), ...childrenOf('mum', 'dad', ...WIDE_KIDS), ...extra])
  return { graph, family: familyOf(graph, 'a') }
}

test('on a narrow screen three or more children are drawn two across, and the tree is not moved', () => {
  const { graph, family } = wide()
  const view = familyViewOf(graph, family, SWITCHES_OFF, { narrow: true })

  assert.deepEqual(sorted(view.stacked), WIDE_KIDS)
  const at = WIDE_KIDS.map((id) => view.drawnAt.get(id)!)
  // In the order they stand, across then down, around the line from their parents.
  const trunk = centreOf(400)
  assert.ok(at[0].x + NODE_W < trunk && at[1].x > trunk)
  assert.equal(at[0].y, at[1].y)
  assert.ok(at[2].y >= at[0].y + NODE_H && at[4].y >= at[2].y + NODE_H)
  // Narrow enough for the narrowest common phone at full size.
  assert.ok(view.box.width <= 340)
  assert.equal(graph.person('e')?.x, 800)

  assert.equal(familyViewOf(graph, family, SWITCHES_OFF).drawnAt.size, 0)
})

test('children are not stacked when they have children, or partners are lit beside them', () => {
  const grandchild = wide([parentOf('a', 'baby')], [person('baby', 0, 400)])
  assert.equal(familyViewOf(grandchild.graph, grandchild.family, SWITCHES_OFF, { narrow: true }).stacked.size, 0)

  const married = wide([unionOf('a', 'spouse')], [person('spouse', -200, 200)])
  assert.equal(familyViewOf(married.graph, married.family, PARTNERS, { narrow: true }).stacked.size, 0)
})

/**
 * Cat and Lin, with their son Sam, a screen apart: Cat has three partners, so she
 * stands among them, and the children by Lin stand in a sibling group of their own.
 */
const APART_PEOPLE = [
  person('cat', 0, 0),
  person('mid', 190, 0),
  person('lin', 380, 0),
  person('sam', 3000, 300),
  person('sue', 3200, 300),
  person('nan', -100, -300),
  person('pop', 90, -300),
]
const APART_EDGES = [unionOf('cat', 'lin'), ...childrenOf('cat', 'lin', 'sam', 'sue'), unionOf('nan', 'pop'), ...childrenOf('nan', 'pop', 'cat')]

test('parents who stand far from their children are drawn over them, and nothing is moved', () => {
  const graph = new FamilyGraph(APART_PEOPLE, APART_EDGES)
  const family = familyOf(graph, 'sam')
  const view = familyViewOf(graph, family, SWITCHES_OFF)

  const over = (3000 + 3200 + NODE_W) / 2
  for (const id of ['cat', 'lin']) {
    const at = view.drawnAt.get(id)!
    assert.equal(at.y, 0)
    assert.ok(Math.abs(at.x + NODE_W / 2 - over) < 140, `${id} is not over the children`)
  }
  assert.ok(view.drawnAt.get('cat')!.x < view.drawnAt.get('lin')!.x)
  assert.ok(view.box.width < 700, `the frame is ${view.box.width} wide`)
  assert.equal(graph.person('cat')?.x, 0)
})

test('grandparents are drawn over the parents where they are now drawn', () => {
  const graph = new FamilyGraph(APART_PEOPLE, APART_EDGES)
  const view = familyViewOf(graph, familyOf(graph, 'sam'), GRANDPARENTS)

  const cat = view.drawnAt.get('cat')!
  const nan = view.drawnAt.get('nan')
  const pop = view.drawnAt.get('pop')
  // Their own recorded places are a screen from Cat's drawn one, so they come in beside her.
  assert.ok(nan !== undefined || pop !== undefined)
  for (const at of [nan, pop]) if (at) assert.ok(Math.abs(at.x - cat.x) < 400)
  assert.ok(view.box.width < 900, `the frame is ${view.box.width} wide`)
})

test('parents already over their children are left where they stand', () => {
  const { graph, family } = setUp()
  assert.equal(familyViewOf(graph, family, SWITCHES_OFF).drawnAt.size, 0)
})

/**
 * Kim and Kay with their children Nia and Saint, with Kris, one of Kim's earlier
 * partners, standing between the two of them. The children stand under the three.
 */
const BETWEEN_PEOPLE = [
  person('kim', 0, 0),
  person('kris', 250, 0),
  person('kay', 500, 0),
  person('nia', 180, 300),
  person('saint', 390, 300),
]
const BETWEEN_EDGES = [unionOf('kim', 'kris'), unionOf('kim', 'kay'), ...childrenOf('kim', 'kay', 'nia', 'saint')]

test('parents with a previous partner standing between them are drawn side by side', () => {
  const graph = new FamilyGraph(BETWEEN_PEOPLE, BETWEEN_EDGES)
  const family = familyOf(graph, 'nia')
  const view = familyViewOf(graph, family, SWITCHES_OFF)

  const kim = view.drawnAt.get('kim')!
  const kay = view.drawnAt.get('kay')!
  assert.equal(kim.y, kay.y)
  assert.equal(kay.x - kim.x, NODE_W + 50)
  // Over the children, and the earlier partner, who would be under one of them, is put away.
  const childrenMiddle = (180 + 390 + NODE_W) / 2
  assert.ok(Math.abs((kim.x + kay.x + NODE_W) / 2 - childrenMiddle) < 1)
  assert.ok(view.hidden.has('kris'))
  assert.equal(graph.person('kay')?.x, 500)
})
