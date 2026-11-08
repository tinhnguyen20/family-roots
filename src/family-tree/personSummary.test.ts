/**
 * The line under a name in a list of people.
 *
 * Pure: a FamilyGraph built from two arrays, and questions about how one person
 * would be introduced to another. No React, no canvas, no server.
 *
 * Usage: npm test
 *
 *        gran
 *          │
 *      ┌───┴───┐
 *     mum     unc
 *      │
 *     kid            solo (in the tree, related to nobody)
 */

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { FamilyGraph } from './familyGraph'
import { lifeDates, personSummary } from './personSummary'
import type { PersonNode, RelationEdge } from './types'

const person = (id: string, birth = '', death = ''): PersonNode => ({
  id,
  name: id.toUpperCase(),
  nicknames: [],
  birth,
  death,
  notes: '',
  photoUrl: '',
  sex: '',
  x: 0,
  y: 0,
})

let edgeId = 0
const parentOf = (from: string, to: string): RelationEdge => ({ id: `p${edgeId++}`, from, to, kind: 'parent' })

const FAMILY = new FamilyGraph(
  [
    person('gran', '1930', '2001'),
    person('mum', '1952'),
    person('unc', '1955'),
    person('kid', '1980'),
    person('solo'),
  ],
  [parentOf('gran', 'mum'), parentOf('gran', 'unc'), parentOf('mum', 'kid')],
)

// ── lifeDates ───────────────────────────────────────────────────

test('a person who lived and died is shown with both dates', () => {
  assert.equal(lifeDates({ birth: '1930', death: '2001' }), '1930–2001')
})

test('a living person is shown with an open-ended date', () => {
  assert.equal(lifeDates({ birth: '1952', death: '' }), '1952–')
})

test('a death date with no birth recorded is still shown', () => {
  assert.equal(lifeDates({ birth: '', death: '2011' }), '–2011')
})

test('a person with no dates at all is shown with nothing', () => {
  assert.equal(lifeDates({ birth: '', death: '' }), '')
})

test('a whole date is shown as its year, so a full date does not crowd the row', () => {
  assert.equal(lifeDates({ birth: '1952-03-14', death: '2011-03-03' }), '1952–2011')
})

test('a date written before dates had fields is shown as it was written', () => {
  assert.equal(lifeDates({ birth: 'circa 1952', death: 'spring 2011' }), 'circa 1952–spring 2011')
})

// ── personSummary ───────────────────────────────────────────────

test('a result is described by what they are to the person you have open', () => {
  assert.equal(personSummary(FAMILY, 'gran', 'kid'), 'grandparent · 1930–2001')
})

test('the relationship is read in the right direction', () => {
  assert.equal(personSummary(FAMILY, 'kid', 'gran'), 'grandchild · 1980–')
})

test('nobody open means no relationship to state, only the dates', () => {
  assert.equal(personSummary(FAMILY, 'gran', null), '1930–2001')
})

test('the person you have open is labelled as such rather than as their own relative', () => {
  assert.equal(personSummary(FAMILY, 'kid', 'kid'), 'open now · 1980–')
})

test('someone with no recorded relation is described by their dates alone', () => {
  assert.equal(personSummary(FAMILY, 'mum', 'solo'), '1952–')
})

test('a person with neither a relationship nor dates is described by nothing', () => {
  assert.equal(personSummary(FAMILY, 'solo', 'kid'), '')
})

test('an aunt or uncle is named the way the rest of the app names one', () => {
  assert.equal(personSummary(FAMILY, 'unc', 'kid'), 'aunt or uncle · 1955–')
})

test('a person the tree does not carry is described by nothing', () => {
  assert.equal(personSummary(FAMILY, 'ghost', 'kid'), '')
})
