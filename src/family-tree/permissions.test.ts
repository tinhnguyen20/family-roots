/**
 * Permissions tests.
 *
 * The module is a table and four lookups, so a test is a question about the
 * table. What these pin is the part a future role must not break: that a
 * capability is asked for by name, that an unknown role is the weakest one
 * rather than the strongest, and that nothing outside the table decides.
 *
 * Usage: npm test
 */

import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  PERMISSIONS,
  ROLES,
  ROLE_LIST,
  can,
  grantableBy,
  labelOf,
  mayChangePhoto,
  roleFromWire,
  wireOf,
  type Permission,
  type Role,
} from './permissions'

test('a viewer may read the tree and change nothing in it', () => {
  assert.equal(can('viewer', 'viewTree'), true)
  assert.equal(can('viewer', 'editPerson'), false)
  assert.equal(can('viewer', 'editRelationships'), false)
  assert.equal(can('viewer', 'renameTree'), false)
  assert.equal(can('viewer', 'invite'), false)
  assert.equal(can('viewer', 'manageMembers'), false)
  assert.equal(can('viewer', 'leaveTree'), true)
})

test('a commenter may comment, and still edit nothing', () => {
  assert.equal(can('commenter', 'comment'), true)
  assert.equal(can('commenter', 'editPerson'), false)
  assert.equal(can('viewer', 'comment'), false)
})

test('an editor may change the tree but not who is in it', () => {
  assert.equal(can('editor', 'editPerson'), true)
  assert.equal(can('editor', 'editRelationships'), true)
  assert.equal(can('editor', 'renameTree'), true)
  assert.equal(can('editor', 'invite'), true)
  assert.equal(can('editor', 'manageMembers'), false)
})

test('only the owner may delete a whole tree', () => {
  // The dashboard offers deletion off the back of this, and the server refuses
  // anyone but FamilyTree.ownerId in `treesRouter.delete('/:id')`: a deleted
  // tree takes its history with it, so no admin the owner invited gets that call.
  assert.equal(can('owner', 'deleteTree'), true)
  assert.equal(can('admin', 'deleteTree'), false)
  assert.equal(can('editor', 'deleteTree'), false)
  assert.equal(can('commenter', 'deleteTree'), false)
  assert.equal(can('viewer', 'deleteTree'), false)
})

test('an admin manages who is in the tree; an editor does not', () => {
  assert.equal(can('admin', 'manageMembers'), true)
  assert.equal(can('owner', 'manageMembers'), true)
  assert.equal(can('editor', 'manageMembers'), false)
})

test('the owner may do everything but leave', () => {
  for (const permission of PERMISSIONS) {
    assert.equal(can('owner', permission), permission !== 'leaveTree', `the owner and ${permission}`)
  }
})

test('every role grants what the role below it grants, but for the owner leaving', () => {
  for (let i = 1; i < ROLE_LIST.length; i++) {
    for (const permission of ROLES[ROLE_LIST[i - 1]].permissions) {
      // The one rung off the ladder, and on purpose: a tree whose owner left
      // would be one nobody could delete.
      if (ROLE_LIST[i] === 'owner' && permission === 'leaveTree') continue
      assert.equal(
        can(ROLE_LIST[i], permission),
        true,
        `${ROLE_LIST[i]} should keep ${permission} from ${ROLE_LIST[i - 1]}`,
      )
    }
  }
})

test('a role only claims permissions the module defines', () => {
  const known = new Set<string>(PERMISSIONS)
  for (const role of ROLE_LIST) {
    for (const permission of ROLES[role].permissions) {
      assert.equal(known.has(permission), true, `${role} claims an unknown permission: ${permission}`)
    }
  }
})

test('roles read back from the wire, and anything unrecognised is the weakest one', () => {
  assert.equal(roleFromWire('VIEWER'), 'viewer')
  assert.equal(roleFromWire('COMMENTER'), 'commenter')
  assert.equal(roleFromWire('EDITOR'), 'editor')
  assert.equal(roleFromWire('ADMIN'), 'admin')
  assert.equal(roleFromWire('OWNER'), 'owner')

  // A role a newer server knows and this bundle does not must not be read as
  // access: least privilege is the safe way to be wrong.
  assert.equal(roleFromWire('SUPERUSER'), 'viewer')
  assert.equal(roleFromWire(null), 'viewer')
  assert.equal(roleFromWire(undefined), 'viewer')
  assert.equal(roleFromWire('constructor'), 'viewer')
})

test('a role round-trips through the wire spelling', () => {
  for (const role of ROLE_LIST) {
    assert.equal(roleFromWire(wireOf(role)), role)
  }
})

test('every role has a label to show a person', () => {
  assert.equal(labelOf('viewer'), 'Can view')
  assert.equal(labelOf('admin'), 'Admin')
  for (const role of ROLE_LIST) {
    assert.ok(labelOf(role).length > 0)
  }
})

test('every role is listed, weakest first', () => {
  assert.deepEqual(ROLE_LIST, ['viewer', 'commenter', 'editor', 'admin', 'owner'])
  assert.deepEqual([...ROLE_LIST].sort(), Object.keys(ROLES).sort())
})

test('the picker offers the roles you may hand out, up to your own and never owner', () => {
  assert.deepEqual(grantableBy('owner'), ['viewer', 'commenter', 'editor', 'admin'])
  assert.deepEqual(grantableBy('admin'), ['viewer', 'commenter', 'editor', 'admin'])
  // An editor used to be offered Admin, which the server then refused.
  assert.deepEqual(grantableBy('editor'), ['viewer', 'commenter', 'editor'])
  assert.deepEqual(grantableBy('viewer'), ['viewer'])
})

test('an unknown permission is refused rather than granted', () => {
  assert.equal(can('admin', 'launchTheMissiles' as Permission), false)
})

test('every role may mark itself and change its own photo', () => {
  // On the lowest rung, so a viewer can put their own face up without being
  // able to edit anyone. Permissions rather than hard-wired, so a future role
  // can be denied them.
  for (const role of ROLE_LIST) {
    assert.equal(can(role, 'markSelf'), true, `${role} and markSelf`)
    assert.equal(can(role, 'editOwnPhoto'), true, `${role} and editOwnPhoto`)
  }
})

test("who may change a person's photo: an editor on anyone, anyone else on their own person", () => {
  // [role, the person, the member's person, may change it]
  const table: [Role, string, string | null, boolean][] = [
    ['viewer', 'ana', 'ana', true],
    ['viewer', 'ana', 'ben', false],
    ['viewer', 'ana', null, false],
    ['commenter', 'ana', 'ana', true],
    ['commenter', 'ana', 'ben', false],
    ['commenter', 'ana', null, false],
    ['editor', 'ana', 'ana', true],
    ['editor', 'ana', 'ben', true],
    ['editor', 'ana', null, true],
    ['admin', 'ana', 'ana', true],
    ['admin', 'ana', 'ben', true],
    ['admin', 'ana', null, true],
    ['owner', 'ana', 'ana', true],
    ['owner', 'ana', 'ben', true],
    ['owner', 'ana', null, true],
  ]
  for (const [role, personId, myPersonId, expected] of table) {
    assert.equal(
      mayChangePhoto(role, personId, myPersonId),
      expected,
      `${role} on ${personId}, marked as ${myPersonId ?? 'nobody'}`,
    )
  }
  assert.deepEqual([...new Set(table.map(([role]) => role))], ROLE_LIST, 'the table covers every role')
})
