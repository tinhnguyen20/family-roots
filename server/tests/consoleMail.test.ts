/**
 * Reading the console mailer's messages back out of a server's output.
 *
 * No server: parseConsoleMail is what tests/auth.integration.ts uses to find
 * the links its instances sent, so the block format it reads is the contract in
 * docs/specs/email-password-sign-in/README.md.
 *
 * Usage: npm test
 */

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createConsoleMailer } from '../src/mail/consoleMailer.js'
import { outsideMail, parseConsoleMail } from './support/consoleMail.js'

const LOG = [
  'family-roots server listening on :4020',
  '[mail] ----- message -----',
  'to: auth-it.alice.0@example.test',
  'subject: confirm your email',
  '',
  'press the link below to confirm.',
  '',
  'http://localhost:5173/#confirm=abc123',
  '[mail] ----- end -----',
  '[worker] drained 3 events',
  '[mail] ----- message -----',
  'to: auth-it.bob.1@example.test',
  'subject: your password was changed',
  '',
  'if this was not you, reset it.',
  '[mail] ----- end -----',
  '',
].join('\n')

test('what was printed outside the messages keeps every other line, and none of theirs', () => {
  const rest = outsideMail(LOG)
  assert.match(rest, /listening on :4020/)
  assert.match(rest, /\[worker\] drained 3 events/)
  assert.doesNotMatch(rest, /abc123|auth-it\.|subject:/)
})

test('each block becomes one message, in the order it was printed', () => {
  assert.deepEqual(parseConsoleMail(LOG), [
    {
      to: 'auth-it.alice.0@example.test',
      subject: 'confirm your email',
      text: 'press the link below to confirm.\n\nhttp://localhost:5173/#confirm=abc123',
    },
    {
      to: 'auth-it.bob.1@example.test',
      subject: 'your password was changed',
      text: 'if this was not you, reset it.',
    },
  ])
})

test('a block still being written is not a message yet', () => {
  const partial = LOG.slice(0, LOG.indexOf('[mail] ----- end -----'))
  assert.deepEqual(parseConsoleMail(partial), [])
})

test('output with no mail in it has no messages', () => {
  assert.deepEqual(parseConsoleMail('family-roots server listening on :4020\n'), [])
})

test('reads back exactly what the console mailer prints', async () => {
  let output = 'family-roots server listening on :4020\n'
  const mailer = createConsoleMailer((block) => { output += `${block}\n` })
  const sent = { to: 'auth-it.carol.2@example.test', subject: 'reset your password', text: 'one\n\ntwo http://localhost:5173/#reset=xyz' }
  await mailer.send({ ...sent, html: '<p>one</p>' })
  assert.deepEqual(parseConsoleMail(output), [sent])
})
