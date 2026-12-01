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

const NAME_AND_PHOTO = "They'll be asked who they are, and for a photo."
const NAME_PHOTO_AND_BIRTHDAYS = "They'll be asked who they are, for a photo, and to check some birthdays."

test('a link to view asks who they are and for a photo: a viewer may not change dates', () => {
  assert.equal(quizInviteLine('viewer'), NAME_AND_PHOTO)
})

test('a link to comment asks who they are and for a photo: commenting is not editing people', () => {
  assert.equal(quizInviteLine('commenter'), NAME_AND_PHOTO)
})

test('a link to edit asks who they are, for a photo, and to check some birthdays', () => {
  assert.equal(quizInviteLine('editor'), NAME_PHOTO_AND_BIRTHDAYS)
})

test('an admin link asks who they are, for a photo, and to check some birthdays', () => {
  assert.equal(quizInviteLine('admin'), NAME_PHOTO_AND_BIRTHDAYS)
})

test('the owner, who is never handed out by a link, would be asked the same as an editor', () => {
  assert.equal(quizInviteLine('owner'), NAME_PHOTO_AND_BIRTHDAYS)
})
