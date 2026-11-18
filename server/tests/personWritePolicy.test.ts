/**
 * Who may write which fields of a person (spec: docs/specs/person-photos.md,
 * "Permissions" and "The two permission answers", the server half).
 *
 * No server, no database: the policy is pure. The route looks up the caller's
 * role and their person; this decides.
 *
 * Usage: npm test
 */

import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { mayUploadPhoto, mayWritePerson } from '../src/lib/personWritePolicy.js'
import type { AccessRole } from '../src/lib/memberPolicy.js'

const PATCHES = {
  'the photo alone': ['photoUrl'],
  'the photo and something else': ['photoUrl', 'name'],
  'something else alone': ['birth'],
  nothing: [],
} as const

type PatchName = keyof typeof PATCHES

// Written out rather than derived, so the table is the rule as the spec states it.
const MAY_EDIT_PEOPLE: AccessRole[] = ['EDITOR', 'ADMIN', 'OWNER']
const MAY_NOT: AccessRole[] = ['VIEWER', 'COMMENTER']

describe('the person-write policy', () => {
  for (const role of MAY_EDIT_PEOPLE) {
    for (const ownPerson of [true, false]) {
      for (const patch of Object.keys(PATCHES) as PatchName[]) {
        it(`lets ${role} write ${patch} on ${ownPerson ? 'their own person' : 'anyone else'}`, () => {
          assert.equal(mayWritePerson({ role, ownPerson, fields: [...PATCHES[patch]] }), true)
        })
      }
    }
  }

  const belowEditor: [ownPerson: boolean, patch: PatchName, allowed: boolean][] = [
    [true, 'the photo alone', true],
    [true, 'the photo and something else', false],
    [true, 'something else alone', false],
    [true, 'nothing', false],
    [false, 'the photo alone', false],
    [false, 'the photo and something else', false],
    [false, 'something else alone', false],
    [false, 'nothing', false],
  ]

  for (const role of MAY_NOT) {
    for (const [ownPerson, patch, allowed] of belowEditor) {
      it(`${allowed ? 'lets' : 'refuses'} ${role} writing ${patch} on ${ownPerson ? 'their own person' : 'anyone else'}`, () => {
        assert.equal(mayWritePerson({ role, ownPerson, fields: [...PATCHES[patch]] }), allowed)
      })
    }
  }
})

// The upload is not tied to a person yet, so it only asks whether the caller could
// put a photo on anyone at all; the attach step above is where "only your own" holds.
describe('who may upload a photo', () => {
  for (const role of MAY_EDIT_PEOPLE) {
    it(`lets ${role} upload, with or without a person`, () => {
      assert.equal(mayUploadPhoto({ role, hasPerson: true }), true)
      assert.equal(mayUploadPhoto({ role, hasPerson: false }), true)
    })
  }
  for (const role of MAY_NOT) {
    it(`lets ${role} upload only once they have said which person they are`, () => {
      assert.equal(mayUploadPhoto({ role, hasPerson: true }), true)
      assert.equal(mayUploadPhoto({ role, hasPerson: false }), false)
    })
  }
})
