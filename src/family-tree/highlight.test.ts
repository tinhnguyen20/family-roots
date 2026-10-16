/**
 * Highlight set tests.
 *
 * Pure: a FamilyGraph built from two arrays, and questions about who lights up.
 * No React, no canvas, no server.
 *
 * Usage: npm test
 */

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { FamilyGraph } from './familyGraph'
import { highlightOptionsFor, highlightedIds, immediateFamilyOf, optionIdOf, sideOf } from './highlight'
import type { Sex } from './sex'
import type { PersonNode, RelationEdge } from './types'

const person = (id: string, sex: Sex = ''): PersonNode => ({
  id,
  name: id.toUpperCase(),
  nicknames: [],
  birth: '',
  death: '',
  notes: '',
  photoUrl: '',
  sex,
  x: 0,
  y: 0,
})

let edgeId = 0
const parentOf = (from: string, to: string): RelationEdge => ({ id: `p${edgeId++}`, from, to, kind: 'parent' })
const unionOf = (from: string, to: string, kind: 'marriage' | 'formerMarriage' = 'marriage'): RelationEdge => ({
  id: `u${edgeId++}`,
  from,
  to,
  kind: 'union',
  unionKind: kind,
})

/**
 * Three generations, both sides, with an in-law and a step-parent.
 *
 *   mgma══mgpa                      pgma══pgpa
 *       │                                │
 *   ┌───┴────┐                           │
 *  aunt══unc mom══════════════════════════dad     mom ┄┄ steve (ended)
 *       │       │                                        │
 *    cousin   ┌─┴──┐                                     │
 *             kid  sis                                halfsib
 *              │
 *           spouse
 *
 * Every question below is asked about KID. STRANGER is in the tree and related
 * to nobody.
 */
function family(): FamilyGraph {
  edgeId = 0
  return new FamilyGraph(
    [
      person('mgma', 'female'),
      person('mgpa', 'male'),
      person('mom', 'female'),
      person('aunt', 'female'),
      person('unc', 'male'),
      person('cousin'),
      person('pgma', 'female'),
      person('pgpa', 'male'),
      person('dad', 'male'),
      person('steve', 'male'),
      person('kid'),
      person('sis'),
      person('halfsib'),
      person('spouse'),
      person('stranger'),
    ],
    [
      unionOf('mgma', 'mgpa'),
      parentOf('mgma', 'mom'),
      parentOf('mgpa', 'mom'),
      parentOf('mgma', 'aunt'),
      parentOf('mgpa', 'aunt'),
      unionOf('aunt', 'unc'),
      parentOf('aunt', 'cousin'),
      parentOf('unc', 'cousin'),
      unionOf('pgma', 'pgpa'),
      parentOf('pgma', 'dad'),
      parentOf('pgpa', 'dad'),
      unionOf('mom', 'dad'),
      parentOf('mom', 'kid'),
      parentOf('dad', 'kid'),
      parentOf('mom', 'sis'),
      parentOf('dad', 'sis'),
      unionOf('mom', 'steve', 'formerMarriage'),
      parentOf('mom', 'halfsib'),
      parentOf('steve', 'halfsib'),
      unionOf('kid', 'spouse'),
    ],
  )
}

const ids = (set: Set<string>) => [...set].sort()

// ── The options offered ───────────────────────────────────────────

test('a person with two parents is offered immediate family and one side each', () => {
  const options = highlightOptionsFor(family(), 'kid')

  assert.deepEqual(
    options.map((o) => [o.id, o.label]),
    [
      ['immediate', 'Immediate family'],
      ['side:mom', "Mom's side"],
      ['side:dad', "Dad's side"],
    ],
  )
})

test('a parent whose sex is unrecorded is named instead', () => {
  const graph = new FamilyGraph(
    [person('kid'), person('mom', 'female'), person('other')],
    [parentOf('mom', 'kid'), parentOf('other', 'kid')],
  )

  assert.deepEqual(
    highlightOptionsFor(graph, 'kid').map((o) => o.label),
    ['Immediate family', "Mom's side", "OTHER's side"],
  )
})

test('two parents of the same sex are both named, so the two options read apart', () => {
  const graph = new FamilyGraph(
    [person('kid'), person('ann', 'female'), person('bea', 'female')],
    [parentOf('ann', 'kid'), parentOf('bea', 'kid')],
  )

  assert.deepEqual(
    highlightOptionsFor(graph, 'kid').map((o) => o.label),
    ['Immediate family', "ANN's side", "BEA's side"],
  )
})

test('a sex this bundle has never heard of reads as unrecorded rather than throwing', () => {
  // People arrive from the shared Y.Doc without passing the wire normalizer, so a
  // value a newer client wrote reaches this untouched.
  const fromTheFuture = { ...person('parent'), sex: 'sidereal' as unknown as Sex }
  const graph = new FamilyGraph([person('kid'), fromTheFuture], [parentOf('parent', 'kid')])

  assert.deepEqual(
    highlightOptionsFor(graph, 'kid').map((o) => o.label),
    ['Immediate family', "PARENT's side"],
  )
})

test('a person with no recorded parents is offered immediate family alone', () => {
  const graph = new FamilyGraph([person('ada')], [])

  assert.deepEqual(
    highlightOptionsFor(graph, 'ada').map((o) => o.id),
    ['immediate'],
  )
})

test('nobody in the tree is offered nothing', () => {
  assert.deepEqual(highlightOptionsFor(family(), 'nobody'), [])
})

test('an option id spells its own choice back', () => {
  for (const option of highlightOptionsFor(family(), 'kid')) {
    assert.equal(optionIdOf(option.choice), option.id)
  }
})

// ── Immediate family ──────────────────────────────────────────────

test('immediate family is parents, partners, children and siblings', () => {
  assert.deepEqual(ids(immediateFamilyOf(family(), 'kid')), ['dad', 'halfsib', 'kid', 'mom', 'sis', 'spouse'])
})

test('immediate family stops at one step: no grandparents, aunts or cousins', () => {
  const set = immediateFamilyOf(family(), 'kid')

  for (const outsider of ['mgma', 'mgpa', 'aunt', 'unc', 'cousin', 'pgma', 'pgpa', 'stranger']) {
    assert.equal(set.has(outsider), false, `${outsider} is not immediate family`)
  }
})

test("a parent's former partner is not immediate family, but the half-sibling is", () => {
  const set = immediateFamilyOf(family(), 'kid')

  assert.equal(set.has('halfsib'), true)
  assert.equal(set.has('steve'), false)
})

test('immediate family of a person with no relations is the person', () => {
  const graph = new FamilyGraph([person('ada')], [])

  assert.deepEqual(ids(immediateFamilyOf(graph, 'ada')), ['ada'])
})

// ── A side of the family ──────────────────────────────────────────

test("a side is that parent's line, everyone descended from it, and their partners", () => {
  assert.deepEqual(ids(sideOf(family(), 'mom')), [
    'aunt',
    'cousin',
    'dad',
    'halfsib',
    'kid',
    'mgma',
    'mgpa',
    'mom',
    'sis',
    'spouse',
    'steve',
    'unc',
  ])
})

test('a side leaves out the other side', () => {
  const momsSide = sideOf(family(), 'mom')

  for (const outsider of ['pgma', 'pgpa', 'stranger']) {
    assert.equal(momsSide.has(outsider), false, `${outsider} is not on mom's side`)
  }
})

test("the other parent is on the side, as the parent's partner", () => {
  assert.equal(sideOf(family(), 'mom').has('dad'), true)
  assert.equal(sideOf(family(), 'dad').has('mom'), true)
})

test('partners are taken one step only: a partner of a partner is not on the side', () => {
  // Steve is Mom's former partner, and Mom is on Dad's side only because she is
  // Dad's partner. Reaching Steve from there would walk the whole tree.
  assert.equal(sideOf(family(), 'dad').has('steve'), false)
  assert.equal(sideOf(family(), 'mom').has('steve'), true)
})

test("a half-sibling is on the shared parent's side and not on the other", () => {
  assert.equal(sideOf(family(), 'mom').has('halfsib'), true)
  assert.equal(sideOf(family(), 'dad').has('halfsib'), false)
})

test('a side nobody is on is empty rather than everyone', () => {
  assert.deepEqual(ids(sideOf(family(), 'nobody')), [])
})

// ── What the canvas asks for ──────────────────────────────────────

test('highlightedIds answers the immediate choice and the side choice', () => {
  const graph = family()

  assert.deepEqual(ids(highlightedIds(graph, 'kid', { kind: 'immediate' })), ids(immediateFamilyOf(graph, 'kid')))
  assert.deepEqual(ids(highlightedIds(graph, 'kid', { kind: 'side', parentId: 'mom' })), ids(sideOf(graph, 'mom')))
})

test('a side choice always lights the person it was chosen for', () => {
  // The selected person is a descendant of the parent, so they are in the set
  // already — but the canvas must never dim whoever is selected.
  assert.equal(highlightedIds(family(), 'kid', { kind: 'side', parentId: 'mom' }).has('kid'), true)
})

test('highlighting nobody lights nobody', () => {
  assert.deepEqual(ids(highlightedIds(family(), 'nobody', { kind: 'immediate' })), [])
})
