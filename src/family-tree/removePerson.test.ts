/**
 * Remove-person confirmation tests.
 *
 * Taking someone off a shared tree is the editor's most destructive act, so what
 * these pin is the friction: nothing but their name, typed back, lets it through
 * — and a name that was typed back correctly is never refused over a difference
 * nobody can see.
 *
 * Usage: npm test
 */

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { UNNAMED_CONFIRMATION, confirmationFor, confirmsRemoval, looksMistyped } from './removePerson'

test('the name typed back confirms', () => {
  assert.equal(confirmsRemoval('Ann Lee', 'Ann Lee'), true)
})

test('space around it is not a different answer', () => {
  assert.equal(confirmsRemoval('  Ann Lee ', 'Ann Lee'), true)
})

test('capitals count', () => {
  assert.equal(confirmsRemoval('ann lee', 'Ann Lee'), false)
})

test('part of the name does not confirm', () => {
  assert.equal(confirmsRemoval('Ann', 'Ann Lee'), false)
})

test('an empty box never confirms, even for a name that is only spaces', () => {
  assert.equal(confirmsRemoval('', 'Ann'), false)
  assert.equal(confirmsRemoval('   ', 'Ann'), false)
  assert.equal(confirmsRemoval('', '   '), false)
})

test('someone unnamed is confirmed by typing the word the dialog asks for', () => {
  assert.equal(confirmationFor('  '), UNNAMED_CONFIRMATION)
  assert.equal(confirmsRemoval(UNNAMED_CONFIRMATION, ''), true)
  assert.equal(confirmsRemoval('Ann', ''), false)
})

test('a Vietnamese name confirms whichever way the keyboard composed its marks', () => {
  const stored = 'Nguyễn Thị Hương'.normalize('NFC')
  const typed = 'Nguyễn Thị Hương'.normalize('NFD')
  assert.notEqual(stored, typed)
  assert.equal(confirmsRemoval(typed, stored), true)
})

test('the marks themselves still count', () => {
  assert.equal(confirmsRemoval('Nguyen Thi Huong', 'Nguyễn Thị Hương'), false)
})

test('a double space inside a name is one space, because that is how it is drawn', () => {
  assert.equal(confirmationFor('Ann  Lee'), 'Ann Lee')
  assert.equal(confirmsRemoval('Ann Lee', 'Ann  Lee'), true)
})

test('a full-length answer that is wrong is called a mistype; a short one is not yet', () => {
  assert.equal(looksMistyped('ann lee', 'Ann Lee'), true)
  assert.equal(looksMistyped('Ann', 'Ann Lee'), false)
  assert.equal(looksMistyped('Ann Lee', 'Ann Lee'), false)
  assert.equal(looksMistyped('', 'Ann Lee'), false)
})
