/**
 * Member list visibility tests.
 *
 * No server, no database, no network: membersAsSeenBy is a pure function over
 * the rows GET /trees/:id loads.
 *
 * Usage: npm test
 */

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { membersAsSeenBy } from '../src/lib/memberView.js'

const OWNER = 'owner'

const MEMBERS = [
  { userId: 'owner', role: 'ADMIN' as const, user: { name: 'Quiet Fox 8', phone: '+15550000000' } },
  { userId: 'admin', role: 'ADMIN' as const, user: { name: 'Brave Otter 42', phone: '+15550000001' } },
  { userId: 'editor', role: 'EDITOR' as const, user: { name: null, phone: '+15550000002' } },
  { userId: 'viewer', role: 'VIEWER' as const, user: { name: 'Calm Heron 17', phone: '+15550000003' } },
]

const rowOf = (rows: ReturnType<typeof membersAsSeenBy>, userId: string) => rows.find((r) => r.userId === userId)!

test('a viewer gets their own phone and no key for anyone else', () => {
  const rows = membersAsSeenBy(MEMBERS, 'viewer', OWNER)
  assert.equal(rowOf(rows, 'viewer').phone, '+15550000003')
  // The key itself, not just its value: JSON keeps a key whose value is
  // an empty string, and a key at all invites a later change to fill it.
  assert.equal('phone' in rowOf(rows, 'owner'), false)
  assert.equal('phone' in rowOf(rows, 'admin'), false)
  assert.equal('phone' in rowOf(rows, 'editor'), false)
})

test('an admin gets no other member’s phone either', () => {
  const rows = membersAsSeenBy(MEMBERS, 'admin', OWNER)
  assert.equal(rowOf(rows, 'admin').phone, '+15550000001')
  assert.deepEqual(rows.filter((r) => 'phone' in r).map((r) => r.userId), ['admin'])
})

test('every member is still listed with their name and role', () => {
  assert.deepEqual(
    membersAsSeenBy(MEMBERS, 'viewer', OWNER).map(({ userId, name, role }) => ({ userId, name, role })),
    [
      { userId: 'owner', name: 'Quiet Fox 8', role: 'OWNER' },
      { userId: 'admin', name: 'Brave Otter 42', role: 'ADMIN' },
      { userId: 'editor', name: null, role: 'EDITOR' },
      { userId: 'viewer', name: 'Calm Heron 17', role: 'VIEWER' },
    ],
  )
})
