import assert from 'node:assert/strict'
import { test } from 'node:test'
import { nameLines } from './personName'

test('a two-word name puts the last word on the second line', () => {
  assert.deepEqual(nameLines('Maya Huang'), { first: 'Maya', last: 'Huang' })
})

test('a one-word name stays on the top line rather than hanging below an empty one', () => {
  assert.deepEqual(nameLines('Kim'), { first: 'Kim', last: '' })
})

test('middle names ride along on the top line', () => {
  assert.deepEqual(nameLines('Nguyễn Thị Minh Khai'), { first: 'Nguyễn Thị Minh', last: 'Khai' })
})

test('a person nobody has named yet has nothing on either line', () => {
  assert.deepEqual(nameLines('   '), { first: '', last: '' })
})

test('the lines are not padded out by whatever spacing the name was typed with', () => {
  assert.deepEqual(nameLines('  Ana   Lucia  Reyes '), { first: 'Ana Lucia', last: 'Reyes' })
})
