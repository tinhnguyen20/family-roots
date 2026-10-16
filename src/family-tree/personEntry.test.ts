/**
 * How a person's entry words a list of relatives.
 *
 * Pure: arrays in, the words between them out. No React, no graph, no server.
 *
 * Usage: npm test
 */

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { childrenByCoParent, separatorAfter } from './personEntry'

/** A list as the entry would read it, so a test asserts a sentence and not an array of commas. */
const sentence = (names: string[]) => names.map((name, i) => name + separatorAfter(i, names.length)).join('')

const child = (name: string, otherParentId: string | null = null) => ({ name, otherParentId })

test('one name stands alone', () => {
  assert.equal(sentence(['Mai']), 'Mai')
})

test('two names are joined by "and", with no comma', () => {
  assert.equal(sentence(['Mai', 'Hùng']), 'Mai and Hùng')
})

test('three or more take commas, and "and" before the last', () => {
  assert.equal(sentence(['Mai', 'Hùng', 'Lan']), 'Mai, Hùng and Lan')
  assert.equal(sentence(['Mai', 'Hùng', 'Lan', 'Tú']), 'Mai, Hùng, Lan and Tú')
})

test('nothing follows the last name, and an empty list has nothing to say', () => {
  assert.equal(separatorAfter(0, 1), '')
  assert.equal(separatorAfter(2, 3), '')
  assert.equal(sentence([]), '')
})

test('children are grouped under the parent they share', () => {
  const groups = childrenByCoParent([child('Cara', 'bob'), child('Eve', 'bob')])

  assert.deepEqual(groups, [{ otherParentId: 'bob', children: [child('Cara', 'bob'), child('Eve', 'bob')] }])
})

test('groups come in the order their first child does', () => {
  const groups = childrenByCoParent([child('Finn', 'tyler'), child('Cara', 'bob'), child('Gus', 'tyler')])

  assert.deepEqual(
    groups.map((group) => [group.otherParentId, group.children.map((row) => row.name)]),
    [
      ['tyler', ['Finn', 'Gus']],
      ['bob', ['Cara']],
    ],
  )
})

test('children with no second parent recorded come last, whenever they were added', () => {
  const groups = childrenByCoParent([child('Dan'), child('Cara', 'bob'), child('Ida')])

  assert.deepEqual(
    groups.map((group) => [group.otherParentId, group.children.map((row) => row.name)]),
    [
      ['bob', ['Cara']],
      [null, ['Dan', 'Ida']],
    ],
  )
})

test('two co-parents who share a name are still two groups', () => {
  const groups = childrenByCoParent([
    { name: 'Cara', otherParentId: 'mai-1' },
    { name: 'Eve', otherParentId: 'mai-2' },
  ])

  assert.equal(groups.length, 2)
})

test('nobody has no groups', () => {
  assert.deepEqual(childrenByCoParent([]), [])
})
