/**
 * The line under "Quiz them when they join": what the quiz will ask whoever
 * joins by the link, worded for the role the link grants
 * (docs/specs/quiz-link.md, user story 6).
 *
 * Usage: npm test
 */

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { quizInviteLine } from './quizInvite'

const NAME_ONLY = "They'll be asked who they are."
const NAME_AND_BIRTHDAYS = "They'll be asked who they are, and to check some birthdays."

test('a link to view asks only who they are: a viewer may not change dates', () => {
  assert.equal(quizInviteLine('viewer'), NAME_ONLY)
})

test('a link to comment asks only who they are: commenting is not editing people', () => {
  assert.equal(quizInviteLine('commenter'), NAME_ONLY)
})

test('a link to edit asks who they are and to check some birthdays', () => {
  assert.equal(quizInviteLine('editor'), NAME_AND_BIRTHDAYS)
})

test('an admin link asks who they are and to check some birthdays', () => {
  assert.equal(quizInviteLine('admin'), NAME_AND_BIRTHDAYS)
})

test('the owner, who is never handed out by a link, would be asked the same as an editor', () => {
  assert.equal(quizInviteLine('owner'), NAME_AND_BIRTHDAYS)
})
