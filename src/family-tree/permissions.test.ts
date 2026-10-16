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
  labelOf,
  roleFromWire,
  wireOf,
  type Permission,
} from './permissions'

test('a viewer may read the tree and change nothing in it', () => {
  assert.equal(can('viewer', 'viewTree'), true)
  assert.equal(can('viewer', 'editPerson'), false)
  assert.equal(can('viewer', 'editRelationships'), false)
  assert.equal(can('viewer', 'renameTree'), false)
  assert.equal(can('viewer', 'invite'), false)
  assert.equal(can('viewer', 'manageMembers'), false)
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

test('only an admin may delete a whole tree', () => {
  // The dashboard offers deletion off the back of this, and the server refuses
  // anything under ADMIN in `treesRouter.delete('/:id')`. Renaming a tree is the
  // most an editor may do to it as a whole.
  assert.equal(can('admin', 'deleteTree'), true)
  assert.equal(can('editor', 'deleteTree'), false)
  assert.equal(can('commenter', 'deleteTree'), false)
  assert.equal(can('viewer', 'deleteTree'), false)
})

test('an admin may do everything the module defines', () => {
  for (const permission of PERMISSIONS) {
    assert.equal(can('admin', permission), true, `an admin should have ${permission}`)
  }
})

test('every role grants what the role below it grants', () => {
  for (let i = 1; i < ROLE_LIST.length; i++) {
    for (const permission of ROLES[ROLE_LIST[i - 1]].permissions) {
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

  // A role a newer server knows and this bundle does not must not be read as
  // access: least privilege is the safe way to be wrong.
  assert.equal(roleFromWire('OWNER'), 'viewer')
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

test('the picker offers every role, weakest first', () => {
  assert.deepEqual(ROLE_LIST, ['viewer', 'commenter', 'editor', 'admin'])
  assert.deepEqual([...ROLE_LIST].sort(), Object.keys(ROLES).sort())
})

test('an unknown permission is refused rather than granted', () => {
  assert.equal(can('admin', 'launchTheMissiles' as Permission), false)
})
