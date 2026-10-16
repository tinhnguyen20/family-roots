/**
 * Whether the generation guide lines are on.
 *
 * Pure but for the Storage it is handed, which the tests supply — the same seam
 * ./recentPeople.test.ts exercises for the same reason.
 *
 * Usage: npm test
 */

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { localGuidesVisibilityStore } from './guidesVisibility'

/** A Storage backed by a Map, which is all this store ever asks of one. */
function fakeStorage(seed: Record<string, string> = {}): Storage {
  const map = new Map(Object.entries(seed))
  return {
    get length() {
      return map.size
    },
    clear: () => map.clear(),
    getItem: (key: string) => map.get(key) ?? null,
    key: (index: number) => [...map.keys()][index] ?? null,
    removeItem: (key: string) => void map.delete(key),
    setItem: (key: string, value: string) => void map.set(key, value),
  }
}

/** A browser that has been told to store nothing — private mode, or a blocked site. */
function refusingStorage(): Storage {
  const refuse = () => {
    throw new Error('storage is disabled')
  }
  return {
    get length(): number {
      return refuse()
    },
    clear: refuse,
    getItem: refuse,
    key: refuse,
    removeItem: refuse,
    setItem: refuse,
  }
}

test('hidden until turned on', () => {
  const store = localGuidesVisibilityStore(() => fakeStorage())
  assert.equal(store.read(), false)
})

test('what was written is still there on the next read', () => {
  const storage = fakeStorage()
  localGuidesVisibilityStore(() => storage).write(true)
  assert.equal(localGuidesVisibilityStore(() => storage).read(), true)
})

test('writing false is read back as false, not as nothing stored', () => {
  const storage = fakeStorage()
  const store = localGuidesVisibilityStore(() => storage)
  store.write(true)
  store.write(false)
  assert.equal(store.read(), false)
})

test('a store that refuses to read counts as hidden rather than throwing', () => {
  assert.equal(localGuidesVisibilityStore(refusingStorage).read(), false)
})

test('a store that refuses to write does not throw', () => {
  assert.doesNotThrow(() => localGuidesVisibilityStore(refusingStorage).write(true))
})

test('a browser with no storage at all is not an error', () => {
  const store = localGuidesVisibilityStore(() => null)
  assert.equal(store.read(), false)
  assert.doesNotThrow(() => store.write(true))
})

test('a stored value that is not "true" is read as hidden', () => {
  for (const junk of ['1', 'yes', 'TRUE', '']) {
    const store = localGuidesVisibilityStore(() => fakeStorage({ 'family-roots.showGenerationGuides': junk }))
    assert.equal(store.read(), false, `${JSON.stringify(junk)} should read as hidden`)
  }
})
