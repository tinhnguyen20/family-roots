/**
 * What a date blank on the quiz holds while it is typed in.
 *
 * Usage: npm test
 */

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { blankDigits } from './quizBlank'

test('a blank keeps the digits typed and nothing else', () => {
  assert.equal(blankDigits('year', '19a8-8'), '1988')
  assert.equal(blankDigits('month', ' 0 3'), '03')
  assert.equal(blankDigits('day', '–'), '')
})

test('a month or a day holds two digits and a year four, so a slip of the thumb goes no further', () => {
  assert.equal(blankDigits('month', '123'), '12')
  assert.equal(blankDigits('day', '0715'), '07')
  assert.equal(blankDigits('year', '19985'), '1998')
})
