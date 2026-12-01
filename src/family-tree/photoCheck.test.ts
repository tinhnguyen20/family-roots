/**
 * Photo check tests.
 *
 * Two things are pinned here. Which chosen files may go on to the crop, and
 * which reason the rest are refused for; and that every refusal a person can
 * meet, from this check or from the server, has a sentence to show them.
 *
 * Usage: npm test
 */

import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  PHOTO_REFUSAL_CODES,
  checkPicture,
  markRefusal,
  photoFailureSentence,
  refusalSentence,
  type ChosenPicture,
  type PhotoAttempt,
  type PictureCheck,
} from './photoCheck'

/** What every sentence here keeps to: the interface's voice and its words. */
function assertInVoice(sentence: string, what: string) {
  assert.ok(sentence.length > 0 && sentence.length <= 80, `${what}: short (${sentence})`)
  assert.match(sentence, /^[a-z]/, `${what}: starts lowercase (${sentence})`)
  assert.doesNotMatch(sentence, /[.!]$/, `${what}: no closing full stop (${sentence})`)
  assert.doesNotMatch(sentence, /\b(user|avatar)s?\b/i, `${what}: says account and photo (${sentence})`)
}

const JPEG = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46])
const PNG = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00])
const GIF = new TextEncoder().encode('GIF89a\x01\x00\x01\x00')
const PDF = new TextEncoder().encode('%PDF-1.7\n')
const PORTRAIT = { width: 600, height: 800 }

test('which chosen files go on to the crop, and why the rest do not', () => {
  const table: [string, ChosenPicture, PictureCheck][] = [
    ['a JPEG', { declaredType: 'image/jpeg', firstBytes: JPEG, size: PORTRAIT }, { ok: true }],
    ['a PNG', { declaredType: 'image/png', firstBytes: PNG, size: PORTRAIT }, { ok: true }],
    ['a type in capitals', { declaredType: 'IMAGE/JPEG', firstBytes: JPEG, size: PORTRAIT }, { ok: true }],
    ['exactly 64 on the shorter side', { declaredType: 'image/png', firstBytes: PNG, size: { width: 64, height: 900 } }, { ok: true }],

    ['a GIF', { declaredType: 'image/gif', firstBytes: GIF, size: PORTRAIT }, { ok: false, reason: 'not-jpeg-or-png' }],
    ['a HEIC', { declaredType: 'image/heic', firstBytes: JPEG, size: PORTRAIT }, { ok: false, reason: 'not-jpeg-or-png' }],
    ['no declared type', { declaredType: '', firstBytes: JPEG, size: PORTRAIT }, { ok: false, reason: 'not-jpeg-or-png' }],
    ['a PDF named as a JPEG', { declaredType: 'image/jpeg', firstBytes: PDF, size: 'would-not-open' }, { ok: false, reason: 'not-jpeg-or-png' }],
    ['an empty file', { declaredType: 'image/png', firstBytes: new Uint8Array(), size: 'would-not-open' }, { ok: false, reason: 'not-jpeg-or-png' }],
    ['the start of a PNG signature only', { declaredType: 'image/png', firstBytes: PNG.slice(0, 4), size: 'would-not-open' }, { ok: false, reason: 'not-jpeg-or-png' }],

    ['a PNG named as a JPEG', { declaredType: 'image/jpeg', firstBytes: PNG, size: PORTRAIT }, { ok: false, reason: 'type-mismatch' }],
    ['a JPEG named as a PNG', { declaredType: 'image/png', firstBytes: JPEG, size: PORTRAIT }, { ok: false, reason: 'type-mismatch' }],

    ['a JPEG the browser would not open', { declaredType: 'image/jpeg', firstBytes: JPEG, size: 'would-not-open' }, { ok: false, reason: 'unreadable' }],
    ['a picture with no size', { declaredType: 'image/jpeg', firstBytes: JPEG, size: { width: 0, height: 0 } }, { ok: false, reason: 'unreadable' }],
    ['a picture whose size is not a number', { declaredType: 'image/jpeg', firstBytes: JPEG, size: { width: Number.NaN, height: 800 } }, { ok: false, reason: 'unreadable' }],

    ['63 on the shorter side', { declaredType: 'image/jpeg', firstBytes: JPEG, size: { width: 1200, height: 63 } }, { ok: false, reason: 'too-small' }],
    ['a thumbnail', { declaredType: 'image/png', firstBytes: PNG, size: { width: 40, height: 40 } }, { ok: false, reason: 'too-small' }],
  ]
  for (const [what, picture, expected] of table) {
    assert.deepEqual(checkPicture(picture), expected, what)
  }
})

test('every refusal code the server sends, and every reason the check gives, has its own sentence', () => {
  // The server's spelling (server/src/photos/intake.ts, IntakeRefusal), written
  // out here rather than read from the module, so a code dropped from it fails.
  const codes = ['not-jpeg-or-png', 'type-mismatch', 'too-many-bytes', 'too-many-pixels', 'too-small', 'unreadable']
  assert.deepEqual([...PHOTO_REFUSAL_CODES].sort(), [...codes].sort())

  const sentences = new Set<string>()
  for (const code of PHOTO_REFUSAL_CODES) {
    const sentence = refusalSentence(code)
    assertInVoice(sentence, code)
    sentences.add(sentence)
  }
  assert.equal(sentences.size, codes.length, 'no two refusals read the same')
})

test('what a refusal says', () => {
  assert.equal(refusalSentence('not-jpeg-or-png'), "that file isn't a JPEG or PNG picture. choose one that is")
  assert.equal(refusalSentence('type-mismatch'), "that file isn't the kind of picture its name says. choose another")
  assert.equal(refusalSentence('unreadable'), "that picture couldn't be opened. choose another")
  assert.equal(refusalSentence('too-small'), 'that picture is too small for a photo. choose one at least 64 pixels each way')
  assert.equal(refusalSentence('too-many-bytes'), 'that picture is too large to send. choose a smaller one')
  assert.equal(refusalSentence('too-many-pixels'), 'that picture has too many pixels. choose a smaller one')
})

/** What apiFetch throws: an ApiError carrying the status and the body's fields. */
function refused(status: number, body: { code?: string; retryAfterSeconds?: number } = {}) {
  return Object.assign(new Error('what the server said'), { status, ...body })
}

test('what a failed photo save says, for each way the server refuses it', () => {
  const table: [string, unknown, PhotoAttempt, string][] = [
    ['an intake refusal', refused(400, { code: 'too-small' }), 'photo', refusalSentence('too-small')],
    ['an intake refusal on your own photo', refused(400, { code: 'type-mismatch' }), 'own-photo', refusalSentence('type-mismatch')],
    ['a body over the cap', refused(413), 'photo', refusalSentence('too-many-bytes')],
    ['a type the server will not take', refused(415), 'photo', "that picture wasn't sent as a JPEG or PNG. try again"],
    ['the tree at its ceiling', refused(409), 'photo', 'this tree has as many photos as it can hold'],
    ['the tree at its ceiling, on your own photo', refused(409), 'own-photo', 'this tree has as many photos as it can hold'],
    ['intake slots busy', refused(503, { retryAfterSeconds: 2 }), 'photo', 'photos are busy just now. try again in a moment'],
    // Editing anyone's photo stopped being allowed: the role was lowered.
    ['a 403 to an editor', refused(403), 'photo', "you can no longer edit this tree, so the photo wasn't saved"],
    // Editing your own photo stopped being allowed: the mark was cleared.
    ['a 403 on your own photo', refused(403), 'own-photo', "this person is no longer marked as you, so the photo wasn't saved"],
    ['no longer a member', refused(404), 'photo', 'you no longer have access to this tree'],
    ['a 400 with no code', refused(400), 'photo', "that didn't go through. try again in a moment"],
    ['a 400 with a code this bundle does not know', refused(400, { code: 'too-blue' }), 'photo', "that didn't go through. try again in a moment"],
    ['a fault', refused(500), 'photo', "that didn't go through. try again in a moment"],
    ['a dropped connection', new TypeError('Failed to fetch'), 'photo', "that didn't go through. try again in a moment"],
    ['nothing at all', undefined, 'photo', "that didn't go through. try again in a moment"],
  ]
  for (const [what, err, attempt, expected] of table) {
    const sentence = photoFailureSentence(err, attempt)
    assert.equal(sentence, expected, what)
    assertInVoice(sentence, what)
  }
})

test('too many photos at once says when to try again, read from the body', () => {
  // retryAfterSeconds, not the Retry-After header, which a cross-origin
  // deployment does not expose to scripts.
  const table: [number | undefined, string][] = [
    [1, 'in a minute'],
    [60, 'in a minute'],
    [61, 'in 2 minutes'],
    [599, 'in 10 minutes'],
    [900, 'in 15 minutes'],
    [3600, 'in 60 minutes'],
    [3601, 'in 2 hours'],
    [0, 'a little later'],
    [-5, 'a little later'],
    [Number.NaN, 'a little later'],
    [undefined, 'a little later'],
  ]
  for (const [seconds, when] of table) {
    const sentence = photoFailureSentence(refused(429, { retryAfterSeconds: seconds }), 'photo')
    assert.equal(sentence, `you've added a lot of photos just now. try again ${when}`, `${seconds} seconds`)
    assertInVoice(sentence, `429 after ${seconds}`)
  }
})

test('what a failed "This is me" says', () => {
  const table: [string, unknown, string][] = [
    // The fixed wording, which the server sends in the same words.
    ['someone else marked them first', refused(409), 'someone else has just said this is them'],
    ['no longer a member', refused(404), 'you no longer have access to this tree'],
    // A person added a moment ago that has not reached Postgres yet.
    ['a person the server has not seen yet', refused(400), "that didn't go through. try again in a moment"],
    ['a fault', refused(500), "that didn't go through. try again in a moment"],
    ['a dropped connection', new TypeError('Failed to fetch'), "that didn't go through. try again in a moment"],
  ]
  for (const [what, err, expected] of table) {
    const sentence = photoFailureSentence(err, 'mark')
    assert.equal(sentence, expected, what)
    assertInVoice(sentence, what)
  }
})

test('a refused "This is me" says the server\'s words for a taken mark, or the session\'s own for a failure', () => {
  assert.equal(markRefusal(null, null), null)
  assert.equal(markRefusal('taken', 'ignored'), 'someone else has just said this is them')
  assert.equal(markRefusal('failed', 'you no longer have access to this tree'), 'you no longer have access to this tree')
  // The session has nothing to add: the plain line.
  assert.equal(markRefusal('failed', null), "that didn't go through. try again in a moment")
  assertInVoice(markRefusal('taken', null) ?? '', 'a taken mark')
})
