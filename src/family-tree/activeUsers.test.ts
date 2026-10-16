/**
 * Active-collaborator list tests.
 *
 * Yjs awareness is per connection, and the avatar row is per person: two windows
 * of the same account are one collaborator with two sessions, not two
 * collaborators. Everything here is the awareness map as y-protocols hands it
 * over, so these tests need no socket and no React.
 *
 * Usage: npm test
 */

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { activeUsersFrom, awarenessUserFrom, type AwarenessState } from './activeUsers'

const state = (id: string | undefined, name: string, color = '#000'): AwarenessState => ({
  user: { ...(id ? { id } : {}), name, color },
})

test('a connection that has not published a user yet is not a collaborator', () => {
  const states = new Map<number, AwarenessState>([
    [1, {}],
    [2, state('u1', 'Ada')],
  ])

  assert.deepEqual(
    activeUsersFrom(states).map((u) => u.name),
    ['Ada'],
  )
})

test('two windows of the same account are one collaborator with two sessions', () => {
  const states = new Map<number, AwarenessState>([
    [7, state('u1', 'Ada')],
    [9, state('u1', 'Ada')],
  ])

  const users = activeUsersFrom(states)

  assert.equal(users.length, 1, 'the same person was listed twice')
  assert.equal(users[0].sessions, 2)
  assert.equal(users[0].userId, 'u1')
})

test('different people stay separate', () => {
  const states = new Map<number, AwarenessState>([
    [1, state('u1', 'Ada')],
    [2, state('u2', 'Bob')],
    [3, state('u1', 'Ada')],
  ])

  const users = activeUsersFrom(states)

  assert.deepEqual(
    users.map((u) => [u.name, u.sessions]),
    [
      ['Ada', 2],
      ['Bob', 1],
    ],
  )
})

test('the lowest connection id represents the person, so avatars hold still', () => {
  // A second window opening, or the first one closing, must not reshuffle the row.
  const both = activeUsersFrom(
    new Map<number, AwarenessState>([
      [50, state('u1', 'Ada')],
      [4, state('u1', 'Ada')],
    ]),
  )

  assert.equal(both[0].clientId, 4)
})

test('order follows the representative connection, not map insertion', () => {
  const users = activeUsersFrom(
    new Map<number, AwarenessState>([
      [30, state('u2', 'Bob')],
      [10, state('u1', 'Ada')],
    ]),
  )

  assert.deepEqual(
    users.map((u) => u.name),
    ['Ada', 'Bob'],
  )
})

/**
 * A client from before the id was published cannot be attributed to a person, so
 * it stays its own row. Collapsing those by name would merge two different
 * people who happen to share one.
 */
test('a session with no user id is its own collaborator', () => {
  const users = activeUsersFrom(
    new Map<number, AwarenessState>([
      [1, state(undefined, 'Ada')],
      [2, state(undefined, 'Ada')],
    ]),
  )

  assert.equal(users.length, 2)
  assert.deepEqual(
    users.map((u) => u.userId),
    [null, null],
  )
})

test('a name is always rendered, even when the client published none', () => {
  const users = activeUsersFrom(
    new Map<number, AwarenessState>([[1, { user: { id: 'u1', name: '', color: '#123' } }]]),
  )

  assert.equal(users.length, 1)
  assert.ok(users[0].name.length > 0, 'an empty name would render a blank avatar')
  assert.equal(users[0].color, '#123')
})

// ── awarenessUserFrom ─────────────────────────────────────────────

test('a published user carries the account id, so two windows can be grouped', () => {
  assert.deepEqual(awarenessUserFrom({ id: 'u1', name: 'Ada' }, '#123'), {
    id: 'u1',
    name: 'Ada',
    color: '#123',
  })
})

test('a user with no account id omits the key rather than publishing undefined', () => {
  const published = awarenessUserFrom({ name: 'Ada' }, '#123')

  assert.equal('id' in published, false, 'an undefined id would survive the wire as a key')
  assert.deepEqual(published, { name: 'Ada', color: '#123' })
})

test('a nameless user still publishes something renderable', () => {
  assert.equal(awarenessUserFrom(null, '#123').name.length > 0, true)
  assert.equal(awarenessUserFrom({ name: null }, '#123').name.length > 0, true)
})
