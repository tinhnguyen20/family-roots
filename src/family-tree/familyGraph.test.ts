/**
 * FamilyGraph tests.
 *
 * The graph is derived and pure, so a test is two arrays and a question. Every
 * assertion here crosses the same interface the Editor and TreeSession use.
 *
 * Usage: npm test
 */

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { FamilyGraph, describeKinship, type Kinship } from './familyGraph'
import type { UnionKind } from './relations'
import type { PersonNode, RelationEdge } from './types'

const person = (id: string): PersonNode => ({
  id,
  name: id.toUpperCase(),
  nicknames: [],
  birth: '',
  death: '',
  notes: '',
  photoUrl: '',
  sex: '',
  x: 0,
  y: 0,
})

let edgeIds = 0
const parentOf = (from: string, to: string): RelationEdge => ({ id: `e${++edgeIds}`, from, to, kind: 'parent' })
const unionOf = (from: string, to: string, unionKind: UnionKind = 'marriage'): RelationEdge => ({
  id: `u${++edgeIds}`,
  from,
  to,
  kind: 'union',
  unionKind,
})

/** Build a graph from an edge list, inventing a person for every id mentioned. */
function graphOf(edges: RelationEdge[], extra: string[] = []): FamilyGraph {
  const ids = new Set<string>(extra)
  for (const edge of edges) {
    ids.add(edge.from)
    ids.add(edge.to)
  }
  return new FamilyGraph([...ids].map(person), edges)
}

/**
 *        alice ══ bob          carl ══ dina
 *           │  │                 │  │
 *          ema  fred ════════════╯  gwen
 *                 │  │
 *                hana
 */
function family() {
  return graphOf([
    unionOf('alice', 'bob'),
    parentOf('alice', 'ema'),
    parentOf('bob', 'ema'),
    parentOf('alice', 'fred'),
    parentOf('bob', 'fred'),
    unionOf('carl', 'dina'),
    parentOf('carl', 'gwen'),
    parentOf('dina', 'gwen'),
    unionOf('fred', 'gwen'),
    parentOf('fred', 'hana'),
    parentOf('gwen', 'hana'),
  ])
}

const relation = (graph: FamilyGraph, a: string, b: string): string =>
  describeKinship(graph.relationshipBetween(a, b))

// ── Adjacency ─────────────────────────────────────────────────────

test('parents, children and partners come back off the index', () => {
  const graph = family()

  assert.deepEqual(graph.parentsOf('ema').sort(), ['alice', 'bob'])
  assert.deepEqual(graph.childrenOf('alice').sort(), ['ema', 'fred'])
  assert.deepEqual(graph.partnersOf('alice'), ['bob'])
  assert.deepEqual(graph.partnersOf('fred'), ['gwen'])
  assert.deepEqual(graph.parentsOf('alice'), [])
})

test('a person nobody recorded answers empty rather than throwing', () => {
  const graph = family()

  assert.deepEqual(graph.parentsOf('nobody'), [])
  assert.deepEqual(graph.childrenOf('nobody'), [])
  assert.deepEqual(graph.ancestorsOf('nobody'), new Map())
  assert.equal(graph.mrca('nobody', 'ema'), null)
  assert.deepEqual(graph.relationshipBetween('nobody', 'ema'), { kind: 'unrelated' })
})

test('an edge to a person the snapshot does not carry is ignored', () => {
  // A person removed locally leaves edges behind for a moment; they are not facts.
  const graph = new FamilyGraph([person('alice'), person('ema')], [parentOf('alice', 'ema'), parentOf('ghost', 'ema')])

  assert.deepEqual(graph.parentsOf('ema'), ['alice'])
})

test('a duplicated parent edge does not duplicate the parent', () => {
  const graph = graphOf([parentOf('alice', 'ema'), parentOf('alice', 'ema')])

  assert.deepEqual(graph.parentsOf('ema'), ['alice'])
})

test('siblings are the other children of a person’s parents, listed once', () => {
  const graph = family()

  // ema and fred share both parents, and are still each other's sibling once.
  assert.deepEqual(graph.siblingsOf('ema'), ['fred'])
  assert.deepEqual(graph.siblingsOf('fred'), ['ema'])
  assert.deepEqual(graph.siblingsOf('gwen'), [], 'an only child has none')
})

test('one shared parent is enough to be listed as a sibling', () => {
  const graph = graphOf([
    parentOf('alice', 'ema'),
    parentOf('bob', 'ema'),
    parentOf('alice', 'fred'),
    parentOf('carl', 'fred'),
    parentOf('carl', 'gwen'),
  ])

  assert.deepEqual(graph.siblingsOf('fred'), ['ema', 'gwen'])
  assert.deepEqual(graph.siblingsOf('ema'), ['fred'], 'gwen shares no parent with ema')
})

test('nobody is a sibling of someone with no recorded parent', () => {
  // Two people entered side by side are not siblings until a parent says so.
  const graph = graphOf([unionOf('alice', 'bob')], ['solo'])

  assert.deepEqual(graph.siblingsOf('alice'), [])
  assert.deepEqual(graph.siblingsOf('solo'), [])
  assert.deepEqual(graph.siblingsOf('nobody'), [])
})

// ── Unions ────────────────────────────────────────────────────────

test('a union reads the same however its edge points', () => {
  const forward = graphOf([unionOf('alice', 'bob')]).unionsOf('alice')[0]
  const backward = graphOf([unionOf('bob', 'alice')]).unionsOf('alice')[0]

  assert.deepEqual(forward.members, ['alice', 'bob'])
  assert.deepEqual(backward.members, ['alice', 'bob'])
})

test('a union carries the kind its edge records', () => {
  const graph = graphOf([unionOf('alice', 'bob', 'formerMarriage')])

  assert.equal(graph.unionsOf('alice')[0].kind, 'formerMarriage')
  assert.equal(graph.unionsOf('bob')[0].kind, 'formerMarriage')
})

test('a union built from an edge with an unknown kind still reads', () => {
  // A fixture or an older Y.Doc value that never went through normalizeEdge.
  const raw = { id: 'u9', from: 'alice', to: 'bob', kind: 'union', unionKind: 'handfasting' }
  const graph = graphOf([raw as unknown as RelationEdge])

  assert.equal(graph.unionsOf('alice')[0].kind, 'marriage')
})

test("a child's union is derived from the parents it shares", () => {
  const graph = family()
  const union = graph.unionOfChild('hana')

  assert.ok(union)
  assert.deepEqual(union.members, ['fred', 'gwen'])
  assert.deepEqual(graph.childrenOfUnion(union.id), ['hana'])
})

test('a child with one recorded parent belongs to no union', () => {
  const graph = graphOf([unionOf('alice', 'bob'), parentOf('alice', 'ema')])

  assert.equal(graph.unionOfChild('ema'), null)
})

test('children by a second partner belong to that union, not the first', () => {
  const graph = graphOf([
    unionOf('alice', 'bob'),
    unionOf('alice', 'carl'),
    parentOf('alice', 'ema'),
    parentOf('bob', 'ema'),
    parentOf('alice', 'fred'),
    parentOf('carl', 'fred'),
  ])

  const withBob = graph.unionOfChild('ema')
  const withCarl = graph.unionOfChild('fred')

  assert.deepEqual(withBob?.members, ['alice', 'bob'])
  assert.deepEqual(withCarl?.members, ['alice', 'carl'])
  assert.deepEqual(graph.childrenOfUnion(withBob!.id), ['ema'])
  assert.deepEqual(graph.childrenOfUnion(withCarl!.id), ['fred'])
})

test('a child of only one member is not a child of the union', () => {
  const graph = graphOf([unionOf('alice', 'bob'), parentOf('alice', 'ema'), parentOf('bob', 'fred')])

  assert.deepEqual(graph.childrenOfUnion(graph.unionsOf('alice')[0].id), [])
})

test('a marriage that ended is still a partnership the graph reports', () => {
  const graph = graphOf([unionOf('alice', 'bob', 'formerMarriage'), unionOf('alice', 'carl')])

  assert.deepEqual(graph.partnersOf('alice').sort(), ['bob', 'carl'])
  assert.deepEqual(
    graph.unionsOf('alice').map((u) => u.kind),
    ['formerMarriage', 'marriage'],
  )
})

test('a union carries the dates recorded on it', () => {
  const edge: RelationEdge = {
    id: 'u1',
    from: 'alice',
    to: 'bob',
    kind: 'union',
    unionKind: 'formerMarriage',
    since: '1962',
    until: '1981',
  }
  const union = graphOf([edge]).unionsOf('alice')[0]

  assert.equal(union.since, '1962')
  assert.equal(union.until, '1981')
})

// ── Ancestry ──────────────────────────────────────────────────────

test('ancestors are counted in generations, the person themselves at zero', () => {
  const depths = family().ancestorsOf('hana')

  assert.equal(depths.get('hana'), 0)
  assert.equal(depths.get('fred'), 1)
  assert.equal(depths.get('gwen'), 1)
  assert.equal(depths.get('alice'), 2)
  assert.equal(depths.get('carl'), 2)
  assert.equal(depths.has('ema'), false)
})

test('an ancestor reachable two ways is reported at the shorter distance', () => {
  // alice is both grandmother and, through a cousin marriage, great-grandmother
  const graph = graphOf([
    parentOf('alice', 'bob'),
    parentOf('alice', 'carl'),
    parentOf('carl', 'dina'),
    parentOf('bob', 'ema'),
    parentOf('dina', 'ema'),
  ])

  assert.equal(graph.ancestorsOf('ema').get('alice'), 2)
})

test('a cycle in the data terminates instead of hanging', () => {
  const graph = graphOf([parentOf('alice', 'bob'), parentOf('bob', 'alice')])

  assert.deepEqual([...graph.ancestorsOf('alice').keys()].sort(), ['alice', 'bob'])
})

test('descendants are counted in generations, the person themselves at zero', () => {
  const depths = family().descendantsOf('alice')

  assert.equal(depths.get('alice'), 0)
  assert.equal(depths.get('ema'), 1)
  assert.equal(depths.get('fred'), 1)
  assert.equal(depths.get('hana'), 2)
  assert.equal(depths.has('gwen'), false, 'a partner of a child is not a descendant')
})

test('a descendant reachable two ways is reported at the shorter distance', () => {
  const graph = graphOf([
    parentOf('alice', 'bob'),
    parentOf('alice', 'carl'),
    parentOf('carl', 'dina'),
    parentOf('bob', 'ema'),
    parentOf('dina', 'ema'),
  ])

  assert.equal(graph.descendantsOf('alice').get('ema'), 2)
})

test('a cycle below a person terminates instead of hanging', () => {
  const graph = graphOf([parentOf('alice', 'bob'), parentOf('bob', 'alice')])

  assert.deepEqual([...graph.descendantsOf('alice').keys()].sort(), ['alice', 'bob'])
})

test('someone the snapshot does not carry has no descendants', () => {
  assert.equal(family().descendantsOf('ghost').size, 0)
})

// ── Most recent common ancestor ────────────────────────────────────

test('siblings report both parents as their nearest common ancestors', () => {
  const found = family().mrca('ema', 'fred')

  assert.ok(found)
  assert.deepEqual(found.ancestors.sort(), ['alice', 'bob'])
  assert.equal(found.depthA, 1)
  assert.equal(found.depthB, 1)
})

test('the nearest common ancestor wins over a further one', () => {
  const found = family().mrca('ema', 'hana')

  assert.ok(found)
  assert.deepEqual(found.ancestors.sort(), ['alice', 'bob'])
  assert.equal(found.depthA, 1, 'alice is one generation above ema')
  assert.equal(found.depthB, 2, 'and two above hana')
})

test('an ancestor is their own most recent common ancestor with a descendant', () => {
  const found = family().mrca('alice', 'hana')

  assert.deepEqual(found, { ancestors: ['alice'], depthA: 0, depthB: 2 })
})

test('two people with no shared ancestry have no common ancestor', () => {
  assert.equal(family().mrca('alice', 'carl'), null)
})

test('a balanced common ancestor is preferred to a lopsided one at the same distance', () => {
  // zoe is 1 up from ada and 3 up from bea (total 4); yan is 2 up from each (total 4)
  const graph = graphOf([
    parentOf('zoe', 'ada'),
    parentOf('zoe', 'kit'),
    parentOf('yan', 'ada'),
    parentOf('yan', 'kit'),
    parentOf('kit', 'ned'),
    parentOf('ned', 'bea'),
  ])

  const found = graph.mrca('ada', 'bea')
  assert.deepEqual(found?.ancestors.sort(), ['yan', 'zoe'])
})

// ── What the traversal means ──────────────────────────────────────

test('blood relations are named from the mrca', () => {
  const graph = family()

  assert.equal(relation(graph, 'ema', 'ema'), 'the same person')
  assert.equal(relation(graph, 'ema', 'alice'), 'parent')
  assert.equal(relation(graph, 'alice', 'ema'), 'child')
  assert.equal(relation(graph, 'hana', 'alice'), 'grandparent')
  assert.equal(relation(graph, 'alice', 'hana'), 'grandchild')
  assert.equal(relation(graph, 'ema', 'fred'), 'sibling')
  assert.equal(relation(graph, 'hana', 'ema'), 'aunt or uncle')
  assert.equal(relation(graph, 'ema', 'hana'), 'niece or nephew')
  assert.equal(relation(graph, 'alice', 'bob'), 'married')
  assert.equal(relation(graph, 'alice', 'carl'), 'no recorded relation')
})

test('one shared parent makes a half-sibling', () => {
  const graph = graphOf([
    unionOf('alice', 'bob'),
    parentOf('alice', 'ema'),
    parentOf('bob', 'ema'),
    parentOf('alice', 'fred'),
    parentOf('carl', 'fred'),
  ])

  assert.equal(relation(graph, 'ema', 'fred'), 'half-sibling')
})

test('cousins count their degree and how far they are removed', () => {
  //         alice ══ bob
  //          │          │
  //         ema        fred
  //          │          │
  //        gwen       hana
  //                     │
  //                    ivy
  const graph = graphOf([
    unionOf('alice', 'bob'),
    parentOf('alice', 'ema'),
    parentOf('bob', 'ema'),
    parentOf('alice', 'fred'),
    parentOf('bob', 'fred'),
    parentOf('ema', 'gwen'),
    parentOf('fred', 'hana'),
    parentOf('hana', 'ivy'),
  ])

  assert.equal(relation(graph, 'gwen', 'hana'), 'first cousin')
  assert.equal(relation(graph, 'gwen', 'ivy'), 'first cousin once removed')
  assert.equal(relation(graph, 'ivy', 'gwen'), 'first cousin once removed')
})

test('a step-relation is a partner of a parent who is not a parent', () => {
  // alice had ema with bob, then married carl, who had fred
  const graph = graphOf([
    parentOf('alice', 'ema'),
    parentOf('bob', 'ema'),
    unionOf('alice', 'carl'),
    parentOf('carl', 'fred'),
  ])

  assert.equal(relation(graph, 'ema', 'carl'), 'step-parent')
  assert.equal(relation(graph, 'carl', 'ema'), 'step-child')
  assert.equal(relation(graph, 'ema', 'fred'), 'step-sibling')
  assert.equal(relation(graph, 'ema', 'alice'), 'parent', 'a real parent is never a step-parent')
})

test('a marriage that ended still leaves a step-relation behind', () => {
  // Every kind a Tree records is one children are raised across, so a parent's
  // former spouse is a step-parent rather than no relation at all.
  const graph = graphOf([parentOf('alice', 'ema'), unionOf('alice', 'carl', 'formerMarriage')])

  assert.equal(relation(graph, 'ema', 'carl'), 'step-parent')
})

test('a previously married couple are still named by their kind', () => {
  const graph = graphOf([unionOf('alice', 'bob', 'formerMarriage')])

  assert.equal(relation(graph, 'alice', 'bob'), 'previously married')
})

test('great- stacks on the further relations', () => {
  const great = (kinship: Kinship) => describeKinship(kinship)

  assert.equal(great({ kind: 'ancestor', generations: 4 }), 'great-great-grandparent')
  assert.equal(great({ kind: 'descendant', generations: 3 }), 'great-grandchild')
  assert.equal(great({ kind: 'auntUncle', generations: 2 }), 'great-aunt or uncle')
  assert.equal(great({ kind: 'cousin', degree: 2, removed: 2 }), 'second cousin twice removed')
})
