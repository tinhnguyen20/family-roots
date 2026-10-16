/**
 * Delete-tree flow tests.
 *
 * The dashboard's most destructive control, so what these pin is the friction:
 * that one press never deletes anything, that the confirmation is refused until
 * the name is typed back, and that anything unexpected lands on `idle` rather
 * than on a stage still pointed at a tree.
 *
 * Pure, so none of it needs React or a server.
 *
 * Usage: npm test
 */

import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  IDLE,
  armedTree,
  choose,
  confirms,
  deleteFailed,
  pressButton,
  startDeleting,
  typeName,
} from './deleteTreeFlow'

test('the first press arms the picker without choosing anything', () => {
  assert.deepEqual(pressButton(IDLE), { stage: 'picking', treeId: null })
})

test('choosing a tree while armed points the flow at it', () => {
  assert.deepEqual(choose(pressButton(IDLE), 'tree-1'), { stage: 'picking', treeId: 'tree-1' })
})

test('choosing the tree already chosen unpicks it, so a misclick is undoable', () => {
  const armed = choose(pressButton(IDLE), 'tree-1')
  assert.deepEqual(choose(armed, 'tree-1'), { stage: 'picking', treeId: null })
})

test('choosing is ignored when the flow was never armed, so rows stay ordinary links', () => {
  assert.deepEqual(choose(IDLE, 'tree-1'), IDLE)
})

test('the second press with a tree chosen asks for confirmation, with nothing typed yet', () => {
  const chosen = choose(pressButton(IDLE), 'tree-1')
  assert.deepEqual(pressButton(chosen), { stage: 'confirming', treeId: 'tree-1', typed: '' })
})

test('the second press with nothing chosen stays armed rather than deleting something', () => {
  const armed = pressButton(IDLE)
  assert.deepEqual(pressButton(armed), { stage: 'picking', treeId: null })
})

test('what is typed is kept against the tree being confirmed', () => {
  const confirming = pressButton(choose(pressButton(IDLE), 'tree-1'))
  assert.deepEqual(typeName(confirming, 'Nguyen Fam'), {
    stage: 'confirming',
    treeId: 'tree-1',
    typed: 'Nguyen Fam',
  })
})

test('typing before the confirmation stage changes nothing', () => {
  assert.deepEqual(typeName(pressButton(IDLE), 'Nguyen Family Tree'), { stage: 'picking', treeId: null })
})

// ── the name check ────────────────────────────────────────────────

/** A flow sitting at the confirmation box for `treeId`, with `typed` in it. */
function confirming(treeId: string, typed: string) {
  return typeName(pressButton(choose(pressButton(IDLE), treeId)), typed)
}

test('the typed name authorises the delete when it is the tree name', () => {
  assert.equal(confirms(confirming('tree-1', 'Nguyen Family Tree'), 'Nguyen Family Tree'), true)
})

test('surrounding whitespace is forgiven on both sides', () => {
  // A trailing space off a paste or a phone keyboard is not a different answer.
  assert.equal(confirms(confirming('tree-1', '  Nguyen Family Tree '), 'Nguyen Family Tree'), true)
  assert.equal(confirms(confirming('tree-1', 'Nguyen Family Tree'), ' Nguyen Family Tree '), true)
})

test('a near miss does not authorise anything', () => {
  assert.equal(confirms(confirming('tree-1', 'Nguyen Family'), 'Nguyen Family Tree'), false)
  assert.equal(confirms(confirming('tree-1', 'Nguyen Family Trees'), 'Nguyen Family Tree'), false)
  assert.equal(confirms(confirming('tree-1', ''), 'Nguyen Family Tree'), false)
})

test('the wrong case is a near miss — the friction is the point', () => {
  assert.equal(confirms(confirming('tree-1', 'nguyen family tree'), 'Nguyen Family Tree'), false)
})

test('a tree whose name is only spaces cannot be confirmed by typing nothing', () => {
  // Otherwise the empty box that opens the stage would already authorise it.
  assert.equal(confirms(confirming('tree-1', ''), '   '), false)
})

test('nothing is authorised from a stage that is not the confirmation', () => {
  assert.equal(confirms(IDLE, 'Nguyen Family Tree'), false)
  assert.equal(confirms(choose(pressButton(IDLE), 'tree-1'), 'Nguyen Family Tree'), false)
})

// ── the request ───────────────────────────────────────────────────

test('a confirmed delete goes in flight against the tree it was confirmed for', () => {
  assert.deepEqual(startDeleting(confirming('tree-1', 'Nguyen Family Tree')), {
    stage: 'deleting',
    treeId: 'tree-1',
  })
})

test('a delete cannot be started from a stage that has not confirmed one', () => {
  assert.deepEqual(startDeleting(IDLE), IDLE)
  assert.deepEqual(startDeleting(choose(pressButton(IDLE), 'tree-1')), { stage: 'picking', treeId: 'tree-1' })
})

test('a second press while the delete is in flight does not start another', () => {
  const inFlight = startDeleting(confirming('tree-1', 'Nguyen Family Tree'))
  assert.deepEqual(pressButton(inFlight), inFlight)
  assert.deepEqual(startDeleting(inFlight), inFlight)
})

test('a failed delete keeps the tree chosen but makes the name be typed again', () => {
  // Retrying is one press away, but the destructive press itself is never
  // repeated on the strength of a confirmation that already failed once.
  const inFlight = startDeleting(confirming('tree-1', 'Nguyen Family Tree'))
  assert.deepEqual(deleteFailed(inFlight, 'tree-1'), { stage: 'picking', treeId: 'tree-1' })
  assert.equal(confirms(deleteFailed(inFlight, 'tree-1'), 'Nguyen Family Tree'), false)
})

test('a failure reported after the wait was abandoned does not re-arm anything', () => {
  // The reply to a delete can land long after the person stopped waiting for
  // it — or after they lined up a different tree. Either way it may only speak
  // for the tree it was sent about.
  assert.deepEqual(deleteFailed(IDLE, 'tree-1'), IDLE)

  const elsewhere = startDeleting(confirming('tree-2', 'Tran Family Tree'))
  assert.deepEqual(deleteFailed(elsewhere, 'tree-1'), elsewhere)
})

// ── what the dashboard reads back ─────────────────────────────────

test('the flow names the tree it is pointed at, whatever stage it is in', () => {
  assert.equal(armedTree(IDLE), null)
  assert.equal(armedTree(pressButton(IDLE)), null)
  assert.equal(armedTree(choose(pressButton(IDLE), 'tree-1')), 'tree-1')
  assert.equal(armedTree(confirming('tree-1', 'Ngu')), 'tree-1')
  assert.equal(armedTree(startDeleting(confirming('tree-1', 'Nguyen Family Tree'))), 'tree-1')
})
