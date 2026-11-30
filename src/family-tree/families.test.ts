/**
 * Family tests.
 *
 * Pure: a FamilyGraph built from two arrays, and questions about the families in
 * it. No React, no canvas, no server.
 *
 * Usage: npm test
 */

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { FamilyGraph } from './familyGraph'
import {
  bottomFamiliesOf,
  describeFamily,
  familiesOf,
  familyBox,
  familyById,
  familyMembers,
  familyOfChild,
  homeFamilyOf,
  parentLineText,
  parentsNoteOf,
  placeInWords,
} from './families'
import { NODE_H, NODE_W } from './types'
import type { PersonNode, RelationEdge } from './types'

const person = (id: string, x = 0, y = 0, name = id.toUpperCase()): PersonNode => ({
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
const unionOf = (from: string, to: string): RelationEdge => ({
  id: `u${edgeId++}`,
  from,
  to,
  kind: 'union',
  unionKind: 'marriage',
})

/** Both of a couple recorded as the parents of each child. */
const childrenOf = (a: string, b: string, ...children: string[]): RelationEdge[] =>
  children.flatMap((child) => [parentOf(a, child), parentOf(b, child)])

/** Who stands in each family, as something a failure can be read from. */
const shape = (families: { parents: string[]; children: string[] }[]) =>
  families.map((f) => `${f.parents.join('+')} > ${f.children.join(',')}`)

test('a couple whose children have no children is a bottom family', () => {
  const graph = new FamilyGraph(
    [person('mom', 0, 0), person('dad', 200, 0), person('kid', 0, 180), person('sis', 200, 180)],
    [unionOf('mom', 'dad'), ...childrenOf('mom', 'dad', 'kid', 'sis')],
  )

  assert.deepEqual(shape(bottomFamiliesOf(graph)), ['mom+dad > kid,sis'])
})

// ── Which groups are families ─────────────────────────────────────

test('a lone recorded parent and their child are a family', () => {
  const graph = new FamilyGraph([person('mom'), person('kid', 0, 180)], [parentOf('mom', 'kid')])

  assert.deepEqual(shape(bottomFamiliesOf(graph)), ['mom > kid'])
})

test('co-parents who were never recorded as a couple are one family', () => {
  const graph = new FamilyGraph(
    [person('mom', 0, 0), person('dad', 200, 0), person('kid', 0, 180), person('sis', 200, 180)],
    childrenOf('mom', 'dad', 'kid', 'sis'),
  )

  assert.deepEqual(shape(bottomFamiliesOf(graph)), ['mom+dad > kid,sis'])
})

test('a couple with no children is not a family', () => {
  const graph = new FamilyGraph([person('mom'), person('dad', 200)], [unionOf('mom', 'dad')])

  assert.deepEqual(familiesOf(graph), [])
  assert.deepEqual(bottomFamiliesOf(graph), [])
})

test('a person joined to nobody is not a family', () => {
  const graph = new FamilyGraph([person('loner')], [])

  assert.deepEqual(familiesOf(graph), [])
  assert.deepEqual(bottomFamiliesOf(graph), [])
})

test('a person with children by two partners heads two families', () => {
  const graph = new FamilyGraph(
    [
      person('ann', 300, 0),
      person('bob', 500, 0),
      person('tyler', 100, 0),
      person('cara', 400, 180),
      person('tim', 200, 180),
    ],
    [
      unionOf('ann', 'bob'),
      unionOf('ann', 'tyler'),
      ...childrenOf('ann', 'bob', 'cara'),
      ...childrenOf('ann', 'tyler', 'tim'),
    ],
  )

  assert.deepEqual(shape(bottomFamiliesOf(graph)), ['tyler+ann > tim', 'ann+bob > cara'])
})

test('a child recorded under one parent alone is a family apart from the couple\'s', () => {
  const graph = new FamilyGraph(
    [person('ann', 300, 0), person('bob', 500, 0), person('cara', 400, 180), person('dan', 200, 180)],
    [unionOf('ann', 'bob'), ...childrenOf('ann', 'bob', 'cara'), parentOf('ann', 'dan')],
  )

  assert.deepEqual(shape(bottomFamiliesOf(graph)), ['ann > dan', 'ann+bob > cara'])
})

// ── Bottom ────────────────────────────────────────────────────────

/**
 * Three generations with a mixed middle one.
 *
 *   gma══gpa
 *      │
 *   ┌──┴───────┐
 *  uncle      mom══dad
 *                │
 *            ┌───┴───┐
 *           kid     sis══inlaw
 *
 * UNCLE has no children; his sister MOM does.
 */
function threeGenerations(): FamilyGraph {
  return new FamilyGraph(
    [
      person('gma', 0, 0),
      person('gpa', 200, 0),
      person('uncle', 0, 180),
      person('mom', 300, 180),
      person('dad', 500, 180),
      person('kid', 300, 360),
      person('sis', 500, 360),
      person('inlaw', 700, 360),
    ],
    [
      unionOf('gma', 'gpa'),
      unionOf('mom', 'dad'),
      unionOf('sis', 'inlaw'),
      ...childrenOf('gma', 'gpa', 'uncle', 'mom'),
      ...childrenOf('mom', 'dad', 'kid', 'sis'),
    ],
  )
}

test('a family with a child who has a child is not a bottom family', () => {
  const graph = threeGenerations()

  assert.deepEqual(shape(familiesOf(graph)), ['gma+gpa > uncle,mom', 'mom+dad > kid,sis'])
  assert.deepEqual(shape(bottomFamiliesOf(graph)), ['mom+dad > kid,sis'])
})

test('a childless sibling of someone with children is in no bottom family', () => {
  const graph = threeGenerations()

  const inAnyBottomFamily = bottomFamiliesOf(graph).some((family) => familyMembers(family).has('uncle'))

  assert.equal(inAnyBottomFamily, false)
})

test("a child's partner does not stop a family being bottom, and is not lit", () => {
  const graph = threeGenerations()

  const [family] = bottomFamiliesOf(graph)

  assert.deepEqual([...familyMembers(family)].sort(), ['dad', 'kid', 'mom', 'sis'])
})

// ── Order ─────────────────────────────────────────────────────────

/** Three couples side by side, each with children under them. */
function threeFamilies(move: Record<string, [number, number]> = {}): FamilyGraph {
  const at = (id: string, x: number, y: number) => person(id, ...(move[id] ?? [x, y]))
  return new FamilyGraph(
    [
      // Recorded right to left, so nothing below can pass by reading the arrays in order.
      at('p5', 800, 0),
      at('p6', 1000, 0),
      at('c3', 900, 180),
      at('p3', 400, 0),
      at('p4', 600, 0),
      at('c2', 500, 180),
      at('p1', 0, 0),
      at('p2', 200, 0),
      at('c1a', 0, 180),
      at('c1b', 200, 180),
    ],
    [...childrenOf('p5', 'p6', 'c3'), ...childrenOf('p3', 'p4', 'c2'), ...childrenOf('p1', 'p2', 'c1a', 'c1b')],
  )
}

test('the stops run left to right by where the children stand', () => {
  assert.deepEqual(shape(bottomFamiliesOf(threeFamilies())), ['p1+p2 > c1a,c1b', 'p3+p4 > c2', 'p5+p6 > c3'])
})

test('the order follows the children and not the parents above them', () => {
  // The middle couple is dragged far to the right; their child stays put.
  const graph = threeFamilies({ p3: [2000, 0], p4: [2200, 0] })

  assert.deepEqual(
    bottomFamiliesOf(graph).map((family) => family.children.join(',')),
    ['c1a,c1b', 'c2', 'c3'],
  )
})

test('moving a child reorders the stops', () => {
  const graph = threeFamilies({ c2: [1500, 180] })

  assert.deepEqual(
    bottomFamiliesOf(graph).map((family) => family.children.join(',')),
    ['c1a,c1b', 'c3', 'c2'],
  )
})

test('a family is placed by the midpoint between its outermost children', () => {
  // c1a and c1b now straddle c2: their midpoint (550) is just right of it (500).
  const graph = threeFamilies({ c1a: [0, 180], c1b: [1100, 180], c3: [2000, 180] })

  assert.deepEqual(
    bottomFamiliesOf(graph).map((family) => family.children.join(',')),
    ['c2', 'c1a,c1b', 'c3'],
  )
})

test('two families one above the other are taken top first', () => {
  const graph = new FamilyGraph(
    [
      person('lowMom', 0, 600),
      person('lowKid', 0, 780),
      person('highMom', 0, 0),
      person('highKid', 0, 180),
    ],
    [parentOf('lowMom', 'lowKid'), parentOf('highMom', 'highKid')],
  )

  assert.deepEqual(shape(bottomFamiliesOf(graph)), ['highMom > highKid', 'lowMom > lowKid'])
})

test('two families standing in the same place keep the order recorded', () => {
  const graph = new FamilyGraph(
    [person('m1'), person('k1'), person('m2'), person('k2')],
    [parentOf('m1', 'k1'), parentOf('m2', 'k2')],
  )

  assert.deepEqual(shape(bottomFamiliesOf(graph)), ['m1 > k1', 'm2 > k2'])
})

test('parents and children are listed left to right as they stand', () => {
  const graph = new FamilyGraph(
    [person('dad', 200, 0), person('mom', 0, 0), person('young', 200, 180), person('old', 0, 180)],
    childrenOf('dad', 'mom', 'young', 'old'),
  )

  assert.deepEqual(shape(bottomFamiliesOf(graph)), ['mom+dad > old,young'])
})

// ── Identity ──────────────────────────────────────────────────────

test("a family keeps its identity when its parents' marriage is recorded afterwards", () => {
  const people = [person('mom', 0, 0), person('dad', 200, 0), person('kid', 0, 180)]
  const parentage = childrenOf('mom', 'dad', 'kid')

  const before = bottomFamiliesOf(new FamilyGraph(people, parentage))[0]
  const after = bottomFamiliesOf(new FamilyGraph(people, [...parentage, unionOf('dad', 'mom')]))[0]

  assert.equal(after.id, before.id)
})

test('a family keeps its identity when its parents swap places', () => {
  const edges = childrenOf('mom', 'dad', 'kid')
  const before = bottomFamiliesOf(new FamilyGraph([person('mom', 0), person('dad', 200), person('kid')], edges))[0]
  const after = bottomFamiliesOf(new FamilyGraph([person('mom', 200), person('dad', 0), person('kid')], edges))[0]

  assert.equal(after.id, before.id)
})

test('two families that share a parent have different identities', () => {
  const graph = new FamilyGraph(
    [person('ann'), person('bob'), person('cara'), person('dan')],
    [...childrenOf('ann', 'bob', 'cara'), parentOf('ann', 'dan')],
  )

  const [first, second] = familiesOf(graph)

  assert.notEqual(first.id, second.id)
})

test('a family is found again by its identity, and not once it stops being one', () => {
  const people = [person('mom'), person('kid')]
  const family = familiesOf(new FamilyGraph(people, [parentOf('mom', 'kid')]))[0]

  assert.deepEqual(familyById(new FamilyGraph(people, [parentOf('mom', 'kid')]), family.id), family)
  assert.equal(familyById(new FamilyGraph(people, []), family.id), null)
})

// ── The family a person is a child of ─────────────────────────────

test('the family a person is a child of is the one their parents head', () => {
  const graph = threeGenerations()

  assert.deepEqual(shape([familyOfChild(graph, 'mom')!]), ['gma+gpa > uncle,mom'])
  assert.deepEqual(shape([familyOfChild(graph, 'kid')!]), ['mom+dad > kid,sis'])
})

test('someone with no recorded parents is a child of no family', () => {
  const graph = threeGenerations()

  assert.equal(familyOfChild(graph, 'gma'), null)
  assert.equal(familyOfChild(graph, 'inlaw'), null)
  assert.equal(familyOfChild(graph, 'nobody'), null)
})

// ── The family a member opens on ──────────────────────────────────

test('someone with children opens on the family they head, not the one they were born into', () => {
  const graph = threeGenerations()

  // MOM is a child of GMA and GPA, and a parent of KID and SIS.
  assert.deepEqual(shape([homeFamilyOf(graph, 'mom')!]), ['mom+dad > kid,sis'])
})

/**
 * ANN has CARA with BOB and TIM with TYLER, the two couples either side of
 * her. Recorded the same way round whichever side each stands: `tylerLeft`
 * only moves people.
 */
function twoPartners(tylerLeft: boolean): FamilyGraph {
  const [bobX, tylerX] = tylerLeft ? [500, 100] : [100, 500]
  return new FamilyGraph(
    [
      person('ann', 300, 0),
      person('bob', bobX, 0),
      person('tyler', tylerX, 0),
      person('cara', (300 + bobX) / 2, 180),
      person('tim', (300 + tylerX) / 2, 180),
    ],
    [unionOf('ann', 'bob'), unionOf('ann', 'tyler'), ...childrenOf('ann', 'bob', 'cara'), ...childrenOf('ann', 'tyler', 'tim')],
  )
}

test('someone with children by two partners opens on whichever family stands further left', () => {
  assert.deepEqual(shape([homeFamilyOf(twoPartners(true), 'ann')!]), ['tyler+ann > tim'])
  assert.deepEqual(shape([homeFamilyOf(twoPartners(false), 'ann')!]), ['bob+ann > cara'])
})

test('someone with no children opens on the family they are a child of', () => {
  const graph = threeGenerations()

  // KID has a sister and parents, and no child; UNCLE has a sister with children.
  assert.deepEqual(shape([homeFamilyOf(graph, 'kid')!]), ['mom+dad > kid,sis'])
  assert.deepEqual(shape([homeFamilyOf(graph, 'uncle')!]), ['gma+gpa > uncle,mom'])
})

test('someone with neither parents nor children recorded has no family to open on', () => {
  const graph = threeGenerations()

  // INLAW is married to SIS, and a partner alone is no family.
  assert.equal(homeFamilyOf(graph, 'inlaw'), null)
  assert.equal(homeFamilyOf(new FamilyGraph([person('loner')], []), 'loner'), null)
  assert.equal(homeFamilyOf(graph, 'nobody'), null)
})

// ── Who is lit, and where they stand ──────────────────────────────

test('who is lit is the parents and the children, and nobody else', () => {
  const graph = threeGenerations()

  const lit = familyMembers(familyOfChild(graph, 'mom')!)

  assert.deepEqual([...lit].sort(), ['gma', 'gpa', 'mom', 'uncle'])
})

test('the box a family occupies holds every member\'s box and nothing more', () => {
  const graph = threeGenerations()

  const box = familyBox(graph, familyOfChild(graph, 'kid')!)

  // mom (300,180) is its top-left; sis (500,360) and dad (500,180) its right edge.
  assert.deepEqual(box, { x: 300, y: 180, width: 200 + NODE_W, height: 180 + NODE_H })
})

// ── The parents note ──────────────────────────────────────────────

/** Both parents of the bottom family have parents of their own; DAD has only one. */
function bothSides(): FamilyGraph {
  return new FamilyGraph(
    [
      person('gpa', 200, 0),
      person('gma', 0, 0),
      person('nana', 600, 0),
      person('mom', 100, 180),
      person('dad', 500, 180),
      person('kid', 300, 360),
    ],
    [...childrenOf('gma', 'gpa', 'mom'), parentOf('nana', 'dad'), ...childrenOf('mom', 'dad', 'kid')],
  )
}

test('the note has one line per parent, naming both of their parents as they stand', () => {
  const graph = bothSides()

  const lines = parentsNoteOf(graph, familyOfChild(graph, 'kid')!)

  assert.deepEqual(lines.map(parentLineText), ['MOM, child of GMA and GPA', 'DAD, child of NANA'])
})

test('each line knows the family its names lead up to', () => {
  const graph = bothSides()

  const [moms, dads] = parentsNoteOf(graph, familyOfChild(graph, 'kid')!)

  assert.equal(moms.familyId, familyOfChild(graph, 'mom')!.id)
  assert.equal(dads.familyId, familyOfChild(graph, 'dad')!.id)
  assert.deepEqual(moms.childOf.map((person) => person.id), ['gma', 'gpa'])
})

test('a parent with no recorded parents has no line', () => {
  const graph = threeGenerations()

  const lines = parentsNoteOf(graph, familyOfChild(graph, 'kid')!)

  // DAD married in: nobody is recorded above him.
  assert.deepEqual(lines.map(parentLineText), ['MOM, child of GMA and GPA'])
})

test('a family whose parents have nobody recorded above them has no lines at all', () => {
  const graph = threeGenerations()

  assert.deepEqual(parentsNoteOf(graph, familyOfChild(graph, 'mom')!), [])
})

test('the note names someone nobody has named the way a sentence would', () => {
  const graph = new FamilyGraph(
    [person('gma', 0, 0, ''), person('mom', 0, 180, '  '), person('kid', 0, 360)],
    [parentOf('gma', 'mom'), parentOf('mom', 'kid')],
  )

  const lines = parentsNoteOf(graph, familyOfChild(graph, 'kid')!)

  assert.deepEqual(lines.map(parentLineText), ['this person, child of this person'])
})

// ── In words ──────────────────────────────────────────────────────

test('a family is described by its parents and its children', () => {
  const graph = threeGenerations()

  assert.equal(describeFamily(graph, familyOfChild(graph, 'kid')!), 'MOM and DAD, parents of KID and SIS')
})

test('a lone parent is described as one', () => {
  const graph = new FamilyGraph(
    [person('mom'), person('a', 0, 180), person('b', 200, 180), person('c', 400, 180)],
    [parentOf('mom', 'a'), parentOf('mom', 'b'), parentOf('mom', 'c')],
  )

  assert.equal(describeFamily(graph, familiesOf(graph)[0]), 'MOM, parent of A, B and C')
})

test('the place is a count until a step is taken, then a position', () => {
  assert.equal(placeInWords(5, null, false), '5 families')
  assert.equal(placeInWords(1, null, false), '1 family')
  assert.equal(placeInWords(5, 2, false), '2 of 5')
  assert.equal(placeInWords(5, 2, true), 'above 2 of 5')
})

// ── Bad data ──────────────────────────────────────────────────────

test('a cycle in the parentage returns instead of hanging', () => {
  const graph = new FamilyGraph(
    [person('a'), person('b'), person('c', 0, 180)],
    [parentOf('a', 'b'), parentOf('b', 'a'), parentOf('b', 'c')],
  )

  // A and B are each other's parent and child. B's children are A and C, and A
  // has a child, so neither family is at the bottom.
  assert.equal(familiesOf(graph).length, 2)
  assert.deepEqual(shape(bottomFamiliesOf(graph)), [])
  assert.deepEqual(parentsNoteOf(graph, familyOfChild(graph, 'c')!).map(parentLineText), ['B, child of A'])
})
