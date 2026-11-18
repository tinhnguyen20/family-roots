/**
 * "This is me" tests: what a person's entry offers the member looking at it.
 *
 * Usage: npm test
 */

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { selfMarkOffer } from './selfMark'

test('a person nobody has marked is offered to a member who has marked nobody', () => {
  assert.equal(selfMarkOffer({ personId: 'ann', myPersonId: null, takenPersonIds: [] }), 'this-is-me')
})

test('a member marked as someone else is still offered an unmarked person, to move their mark', () => {
  assert.equal(selfMarkOffer({ personId: 'ann', myPersonId: 'bob', takenPersonIds: [] }), 'this-is-me')
})

test("the member's own person says so, and offers to take it back", () => {
  assert.equal(selfMarkOffer({ personId: 'ann', myPersonId: 'ann', takenPersonIds: [] }), 'this-is-you')
})

test('a person someone else has marked offers nothing and says nothing', () => {
  assert.equal(selfMarkOffer({ personId: 'ann', myPersonId: null, takenPersonIds: ['ann'] }), 'nothing')
  assert.equal(selfMarkOffer({ personId: 'ann', myPersonId: 'bob', takenPersonIds: ['cara', 'ann'] }), 'nothing')
})

test('a member who may not mark themselves is offered nothing anywhere', () => {
  assert.equal(selfMarkOffer({ personId: 'ann', myPersonId: null, takenPersonIds: [], mayMark: false }), 'nothing')
  assert.equal(selfMarkOffer({ personId: 'ann', myPersonId: 'ann', takenPersonIds: [], mayMark: false }), 'nothing')
})
