import assert from 'node:assert/strict'
import { test } from 'node:test'
import { normalizePerson, type RawPerson } from './person'

/**
 * Pure: no React, no doc, no server. `node --import tsx --test`.
 *
 * The case that matters is the one a persisted Y.Doc blob actually holds: a
 * person written before nicknames existed, who has no such key. Everything
 * downstream types the field as `string[]` and calls `.map` on it, so a missing
 * one threw during render and took the editor down to a white screen.
 */
const FROM_BLOB = {
  id: 'p1',
  name: 'Nguyễn Văn An',
  birth: '1950',
  death: '',
  notes: '',
  photoUrl: '',
  x: 10,
  y: 20,
} as RawPerson

test('a person with no nicknames key gets an empty array, not undefined', () => {
  const person = normalizePerson(FROM_BLOB)
  assert.deepEqual(person.nicknames, [])
  // the contract every consumer relies on
  assert.doesNotThrow(() => person.nicknames.map((n) => n))
})

test('a null nicknames is an empty array too', () => {
  assert.deepEqual(normalizePerson({ ...FROM_BLOB, nicknames: null }).nicknames, [])
})

test('nicknames that are there are carried through untouched', () => {
  assert.deepEqual(normalizePerson({ ...FROM_BLOB, nicknames: ['An', 'Cu Ti'] }).nicknames, [
    'An',
    'Cu Ti',
  ])
})

test('a missing sex reads as unrecorded, and an unknown one is not carried around', () => {
  assert.equal(normalizePerson(FROM_BLOB).sex, '')
  assert.equal(normalizePerson({ ...FROM_BLOB, sex: 'toString' }).sex, '')
  assert.equal(normalizePerson({ ...FROM_BLOB, sex: 'female' }).sex, 'female')
})

test('everything else is passed through as recorded', () => {
  const person = normalizePerson(FROM_BLOB)
  assert.equal(person.id, 'p1')
  assert.equal(person.name, 'Nguyễn Văn An')
  assert.equal(person.birth, '1950')
  assert.equal(person.x, 10)
  assert.equal(person.y, 20)
})
