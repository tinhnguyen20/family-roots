import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import {
  assertCanChangeRole,
  assertCanGrant,
  assertCanRemove,
  atLeast,
  canManageInvite,
  effectiveRole,
  rolesAbove,
} from '../src/lib/memberPolicy.js'
import { HttpError } from '../src/middleware/errorHandler.js'

const refused = (fn: () => void) =>
  assert.throws(fn, (err: unknown) => err instanceof HttpError && err.status === 403)

describe('the owner', () => {
  it('is whoever ownerId names, whatever their membership row says', () => {
    assert.equal(effectiveRole('ADMIN', true), 'OWNER')
    // An admin from before this demoted them; it changes nothing.
    assert.equal(effectiveRole('VIEWER', true), 'OWNER')
    assert.equal(effectiveRole('ADMIN', false), 'ADMIN')
  })

  it('outranks an admin, which is what makes deleting the tree theirs alone', () => {
    assert.equal(atLeast('OWNER', 'OWNER'), true)
    assert.equal(atLeast('ADMIN', 'OWNER'), false)
    assert.equal(atLeast('OWNER', 'ADMIN'), true)
  })

  it('cannot have their role changed', () => {
    refused(() => assertCanChangeRole({ isOwner: true }))
    assertCanChangeRole({ isOwner: false })
  })

  it('cannot be removed by an admin, nor leave', () => {
    refused(() => assertCanRemove({ userId: 'admin', role: 'ADMIN' }, { userId: 'owner', isOwner: true }))
    refused(() => assertCanRemove({ userId: 'owner', role: 'OWNER' }, { userId: 'owner', isOwner: true }))
  })
})

describe('removing a member', () => {
  it('lets anyone else leave', () => {
    for (const role of ['VIEWER', 'COMMENTER', 'EDITOR', 'ADMIN'] as const) {
      assertCanRemove({ userId: 'me', role }, { userId: 'me', isOwner: false })
    }
  })

  it('takes an admin to remove somebody else, another admin included', () => {
    assertCanRemove({ userId: 'owner', role: 'OWNER' }, { userId: 'cousin', isOwner: false })
    assertCanRemove({ userId: 'admin', role: 'ADMIN' }, { userId: 'other-admin', isOwner: false })
    refused(() => assertCanRemove({ userId: 'editor', role: 'EDITOR' }, { userId: 'cousin', isOwner: false }))
    refused(() => assertCanRemove({ userId: 'viewer', role: 'VIEWER' }, { userId: 'cousin', isOwner: false }))
  })
})

describe('granting a role', () => {
  it('goes up to your own and no further', () => {
    assertCanGrant('EDITOR', 'EDITOR')
    assertCanGrant('EDITOR', 'VIEWER')
    refused(() => assertCanGrant('EDITOR', 'ADMIN'))
    assertCanGrant('OWNER', 'ADMIN')
  })

  it('names the roles a demoted member\'s links may no longer hand out', () => {
    assert.deepEqual(rolesAbove('VIEWER'), ['COMMENTER', 'EDITOR', 'ADMIN'])
    assert.deepEqual(rolesAbove('EDITOR'), ['ADMIN'])
    assert.deepEqual(rolesAbove('ADMIN'), [])
  })
})

describe('managing an invite', () => {
  it('is for an admin, or for whoever made the link', () => {
    assert.equal(canManageInvite({ userId: 'a', role: 'ADMIN' }, { createdById: 'someone' }), true)
    assert.equal(canManageInvite({ userId: 'o', role: 'OWNER' }, { createdById: null }), true)
    assert.equal(canManageInvite({ userId: 'e', role: 'EDITOR' }, { createdById: 'e' }), true)
    assert.equal(canManageInvite({ userId: 'e', role: 'EDITOR' }, { createdById: 'someone' }), false)
    // A link from before creators were recorded is an admin's to revoke.
    assert.equal(canManageInvite({ userId: 'e', role: 'EDITOR' }, { createdById: null }), false)
  })
})
