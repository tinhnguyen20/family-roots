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
import { membersAsSeenBy, peopleMarkedByOthers } from '../src/lib/memberView.js'

const MEMBERS = [
  { userId: 'admin', role: 'ADMIN' as const, user: { name: 'Brave Otter 42', phone: '+15550000001' } },
  { userId: 'editor', role: 'EDITOR' as const, user: { name: null, phone: '+15550000002' } },
  { userId: 'viewer', role: 'VIEWER' as const, user: { name: 'Calm Heron 17', phone: '+15550000003' } },
]

const rowOf = (rows: ReturnType<typeof membersAsSeenBy>, userId: string) => rows.find((r) => r.userId === userId)!

test('a viewer gets their own phone and no key for anyone else', () => {
  const rows = membersAsSeenBy(MEMBERS, 'viewer')
  assert.equal(rowOf(rows, 'viewer').phone, '+15550000003')
  // The key itself, not just its value: JSON keeps a key whose value is
  // an empty string, and a key at all invites a later change to fill it.
  assert.equal('phone' in rowOf(rows, 'admin'), false)
  assert.equal('phone' in rowOf(rows, 'editor'), false)
})

test('an admin gets no other member’s phone either', () => {
  const rows = membersAsSeenBy(MEMBERS, 'admin')
  assert.equal(rowOf(rows, 'admin').phone, '+15550000001')
  assert.deepEqual(rows.filter((r) => 'phone' in r).map((r) => r.userId), ['admin'])
})

test('every member is still listed with their name and role', () => {
  assert.deepEqual(
    membersAsSeenBy(MEMBERS, 'viewer').map(({ userId, name, role }) => ({ userId, name, role })),
    [
      { userId: 'admin', name: 'Brave Otter 42', role: 'ADMIN' },
      { userId: 'editor', name: null, role: 'EDITOR' },
      { userId: 'viewer', name: 'Calm Heron 17', role: 'VIEWER' },
    ],
  )
})

// Who marked whom stays between a member and the admins (spec: person-photos.md,
// "The mark"). Opening a tree tells everyone which people are taken, and nobody
// which account took them.
const MARKED = [
  { ...MEMBERS[0], personId: 'p-grandma' },
  { ...MEMBERS[1], personId: null },
  { ...MEMBERS[2], personId: 'p-me' },
]

test('the member list says nothing about who marked whom', () => {
  for (const viewer of ['admin', 'editor', 'viewer']) {
    for (const row of membersAsSeenBy(MARKED, viewer)) {
      assert.equal('personId' in row, false)
      assert.equal(JSON.stringify(row).includes('p-'), false)
    }
  }
})

test('the people taken are the ones other members marked, with no accounts attached', () => {
  assert.deepEqual(peopleMarkedByOthers(MARKED, 'viewer'), ['p-grandma'])
  assert.deepEqual(peopleMarkedByOthers(MARKED, 'admin'), ['p-me'])
  assert.deepEqual(peopleMarkedByOthers(MARKED, 'editor'), ['p-grandma', 'p-me'])
})
