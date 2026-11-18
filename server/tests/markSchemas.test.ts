/**
 * The bodies that make and clear a mark (spec: docs/specs/person-photos.md,
 * "Mark yourself", "Clear a member's mark").
 *
 * Shapes only; whether the person is in the tree, or already taken, is the
 * route's to find out, and the photo routes' integration script pins it.
 *
 * Usage: npm test
 */

import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { markSelfSchema, updateMemberSchema } from '../src/lib/validation.js'

describe('marking yourself', () => {
  it('names a person, or none to take the mark back', () => {
    assert.deepEqual(markSelfSchema.parse({ personId: 'p1' }), { personId: 'p1' })
    assert.deepEqual(markSelfSchema.parse({ personId: null }), { personId: null })
  })

  it('refuses a body that says neither', () => {
    for (const body of [{}, { personId: '' }, { personId: 7 }, { personId: 'x'.repeat(200) }, null]) {
      assert.equal(markSelfSchema.safeParse(body).success, false, JSON.stringify(body))
    }
  })
})

describe("an admin changing a member", () => {
  it('still changes a role', () => {
    assert.deepEqual(updateMemberSchema.parse({ role: 'EDITOR' }), { role: 'EDITOR' })
  })

  it("clears a member's mark", () => {
    assert.deepEqual(updateMemberSchema.parse({ personId: null }), { personId: null })
  })

  it('never sets one: an admin cannot mark someone on their behalf', () => {
    assert.equal(updateMemberSchema.safeParse({ personId: 'p1' }).success, false)
    assert.equal(updateMemberSchema.safeParse({ role: 'VIEWER', personId: 'p1' }).success, false)
  })

  it('refuses a body that changes nothing', () => {
    assert.equal(updateMemberSchema.safeParse({}).success, false)
  })
})
