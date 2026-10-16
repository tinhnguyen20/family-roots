/**
 * Candidacy tests.
 *
 * Pure: a FamilyGraph built from two arrays, and one question at a time about
 * who may be picked as somebody's parent or child. No React, no canvas, no
 * session.
 *
 * Usage: npm test
 */

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { canAddParent, candidacyOf, candidatesFor, describeOption, describeRefusal } from './candidacy'
import { FamilyGraph } from './familyGraph'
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

let edgeId = 0
const parentOf = (from: string, to: string): RelationEdge => ({ id: `p${edgeId++}`, from, to, kind: 'parent' })
const unionOf = (from: string, to: string): RelationEdge => ({
  id: `u${edgeId++}`,
  from,
  to,
  kind: 'union',
  unionKind: 'marriage',
})

/**
 * Four generations down one line, with the two shapes of child a question about
 * parents turns on: KID has both parents recorded, HALF has only DAD.
 *
 *   gma══gpa
 *      │
 *     mom══dad                 stranger
 *        │   ╲
 *     ┌──┴─┐  ╲
 *    kid  sis  half
 *     │         │
 *    baby      tot
 *
 * STRANGER is in the tree and related to nobody.
 */
function family(): FamilyGraph {
  edgeId = 0
  return new FamilyGraph(
    ['gma', 'gpa', 'mom', 'dad', 'kid', 'sis', 'half', 'baby', 'tot', 'stranger'].map(person),
    [
      unionOf('gma', 'gpa'),
      unionOf('mom', 'dad'),
      parentOf('gma', 'mom'),
      parentOf('gpa', 'mom'),
      parentOf('mom', 'kid'),
      parentOf('dad', 'kid'),
      parentOf('mom', 'sis'),
      parentOf('dad', 'sis'),
      parentOf('dad', 'half'),
      parentOf('kid', 'baby'),
      parentOf('half', 'tot'),
    ],
  )
}

// ── Choosing a parent ─────────────────────────────────────────────

test('someone unrelated may be picked as a parent', () => {
  assert.deepEqual(candidacyOf(family(), 'half', 'parent', 'stranger'), { ok: true })
})

test('the partner of the one recorded parent may be picked as the second', () => {
  assert.deepEqual(candidacyOf(family(), 'half', 'parent', 'mom'), { ok: true })
})

test('nobody is their own parent', () => {
  assert.deepEqual(candidacyOf(family(), 'half', 'parent', 'half'), { ok: false, reason: 'self' })
})

test('a parent already recorded is not picked again', () => {
  assert.deepEqual(candidacyOf(family(), 'half', 'parent', 'dad'), { ok: false, reason: 'already' })
})

test('a child cannot be picked as a parent, nor can a grandchild', () => {
  assert.deepEqual(candidacyOf(family(), 'half', 'parent', 'tot'), { ok: false, reason: 'loop' })
  assert.deepEqual(candidacyOf(family(), 'mom', 'parent', 'baby'), { ok: false, reason: 'loop' })
})

test('nobody may be picked as a third parent', () => {
  assert.deepEqual(candidacyOf(family(), 'kid', 'parent', 'stranger'), { ok: false, reason: 'full' })
})

test('someone who is not in the tree is nobody’s parent', () => {
  assert.deepEqual(candidacyOf(family(), 'half', 'parent', 'ghost'), { ok: false, reason: 'missing' })
  assert.deepEqual(candidacyOf(family(), 'ghost', 'parent', 'stranger'), { ok: false, reason: 'missing' })
})

// ── Choosing a child ──────────────────────────────────────────────

test('someone unrelated may be picked as a child', () => {
  assert.deepEqual(candidacyOf(family(), 'mom', 'child', 'stranger'), { ok: true })
})

test('someone with one recorded parent may be picked as a child', () => {
  assert.deepEqual(candidacyOf(family(), 'mom', 'child', 'half'), { ok: true })
})

test('nobody is their own child', () => {
  assert.deepEqual(candidacyOf(family(), 'mom', 'child', 'mom'), { ok: false, reason: 'self' })
})

test('a child already recorded is not picked again', () => {
  assert.deepEqual(candidacyOf(family(), 'mom', 'child', 'kid'), { ok: false, reason: 'already' })
})

test('a parent cannot be picked as a child, nor can a grandparent', () => {
  assert.deepEqual(candidacyOf(family(), 'kid', 'child', 'mom'), { ok: false, reason: 'loop' })
  assert.deepEqual(candidacyOf(family(), 'kid', 'child', 'gma'), { ok: false, reason: 'loop' })
})

test('someone with two recorded parents cannot be picked as a child', () => {
  assert.deepEqual(candidacyOf(family(), 'stranger', 'child', 'kid'), { ok: false, reason: 'full' })
})

// ── What a person is offered at all ───────────────────────────────

test('a parent may be added until two are recorded', () => {
  const graph = family()
  assert.equal(canAddParent(graph, 'stranger'), true)
  assert.equal(canAddParent(graph, 'half'), true)
  assert.equal(canAddParent(graph, 'kid'), false)
  assert.equal(canAddParent(graph, 'ghost'), false)
})

test('the people who may be picked as a parent are everyone the rule allows', () => {
  // HALF has DAD already and TOT below; everyone else in the tree is open.
  assert.deepEqual(
    [...candidatesFor(family(), 'half', 'parent')].sort(),
    ['baby', 'gma', 'gpa', 'kid', 'mom', 'sis', 'stranger'],
  )
})

test('the people who may be picked as a child are everyone the rule allows', () => {
  // KID's own line is out — MOM, DAD, GMA and GPA above, BABY already hers —
  // and so is SIS, who has both parents recorded.
  assert.deepEqual([...candidatesFor(family(), 'kid', 'child')].sort(), ['half', 'stranger', 'tot'])
})

test('someone with two parents has nobody to pick as a third', () => {
  assert.deepEqual([...candidatesFor(family(), 'kid', 'parent')], [])
})

test('a tree of one has nobody to pick', () => {
  const alone = new FamilyGraph([person('only')], [])
  assert.deepEqual([...candidatesFor(alone, 'only', 'parent')], [])
  assert.deepEqual([...candidatesFor(alone, 'only', 'child')], [])
})

// ── Saying no ─────────────────────────────────────────────────────

test('a refusal says why, in terms of the two people and the relative', () => {
  const names = { person: 'Dan', candidate: 'Cara' }
  assert.equal(describeRefusal('self', 'parent', names), 'Dan cannot be their own parent')
  assert.equal(describeRefusal('self', 'child', names), 'Dan cannot be their own child')
  assert.equal(describeRefusal('already', 'parent', names), 'Cara is already Dan’s parent')
  assert.equal(describeRefusal('already', 'child', names), 'Cara is already Dan’s child')
  assert.equal(describeRefusal('loop', 'parent', names), 'Cara descends from Dan, so cannot be their parent')
  assert.equal(describeRefusal('loop', 'child', names), 'Dan descends from Cara, so cannot be their parent')
  assert.equal(describeRefusal('full', 'parent', names), 'Dan already has two parents')
  assert.equal(describeRefusal('full', 'child', names), 'Cara already has two parents')
  assert.equal(describeRefusal('missing', 'child', names), 'that person is no longer in the tree')
})

// ── Saying what each option does ──────────────────────────────────

test('each half of the choice says which relative it is about, and for whom', () => {
  assert.equal(describeOption('new', 'parent', 'Dan'), 'Add a new person as Dan’s parent')
  assert.equal(describeOption('new', 'child', 'Dan'), 'Add a new person as Dan’s child')
  assert.equal(describeOption('existing', 'parent', 'Dan'), 'Choose someone already in the tree as Dan’s parent')
  assert.equal(describeOption('existing', 'child', 'Dan'), 'Choose someone already in the tree as Dan’s child')
})

test('someone nobody has named is still someone the options can be about', () => {
  assert.equal(describeOption('new', 'parent', '  '), 'Add a new person as this person’s parent')
})
