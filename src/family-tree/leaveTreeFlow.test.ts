/**
 * Leave-tree flow tests: that one press never leaves anything, that the button
 * never picks a tree by itself, and that a late reply cannot re-arm a picker.
 *
 * Usage: npm test
 */

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { LEAVE_IDLE, chooseToLeave, leaveFailed, pressLeave, treeToLeave } from './leaveTreeFlow'

test('the first press arms the picker without choosing anything', () => {
  assert.deepEqual(pressLeave(LEAVE_IDLE), { stage: 'picking', treeId: null })
})

test('pressing again with nothing chosen stays armed and leaves nothing', () => {
  const armed = pressLeave(LEAVE_IDLE)
  assert.deepEqual(pressLeave(armed), armed)
})

test('a chosen tree is left on the next press, and only that tree', () => {
  const chosen = chooseToLeave(pressLeave(LEAVE_IDLE), 't1')
  assert.deepEqual(pressLeave(chosen), { stage: 'leaving', treeId: 't1' })
})

test('pressing the chosen row again unpicks it; another row moves the choice', () => {
  const chosen = chooseToLeave(pressLeave(LEAVE_IDLE), 't1')
  assert.equal(treeToLeave(chooseToLeave(chosen, 't1')), null)
  assert.equal(treeToLeave(chooseToLeave(chosen, 't2')), 't2')
})

test('a row pressed while idle or leaving chooses nothing', () => {
  assert.deepEqual(chooseToLeave(LEAVE_IDLE, 't1'), LEAVE_IDLE)
  const leaving = { stage: 'leaving', treeId: 't1' } as const
  assert.deepEqual(chooseToLeave(leaving, 't2'), leaving)
})

test('a refused leave goes back to the picker with the tree still chosen', () => {
  assert.deepEqual(leaveFailed({ stage: 'leaving', treeId: 't1' }, 't1'), { stage: 'picking', treeId: 't1' })
})

test('a late refusal about another tree, or after backing out, changes nothing', () => {
  const leaving = { stage: 'leaving', treeId: 't2' } as const
  assert.deepEqual(leaveFailed(leaving, 't1'), leaving)
  assert.deepEqual(leaveFailed(LEAVE_IDLE, 't1'), LEAVE_IDLE)
})
