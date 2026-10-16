/**
 * The people this viewer looked at last.
 *
 * Pure but for the Storage it is handed, which the tests supply: there is no
 * localStorage under `node --test`, and that is exactly why the seam exists.
 *
 * Usage: npm test
 */

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { RECENT_LIMIT, localRecentStore, recentKey, withRecent } from './recentPeople'

/** A Storage backed by a Map, which is all these three functions ever ask of one. */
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

// ── withRecent, the pure part ───────────────────────────────────

test('the newest viewed person is at the head of the list', () => {
  assert.deepEqual(withRecent(['b', 'c'], 'a'), ['a', 'b', 'c'])
})

test('viewing someone already on the list moves them to the head rather than repeating them', () => {
  assert.deepEqual(withRecent(['b', 'c', 'a'], 'a'), ['a', 'b', 'c'])
})

test('viewing the person already at the head leaves the list untouched', () => {
  assert.deepEqual(withRecent(['a', 'b'], 'a'), ['a', 'b'])
})

test('the list is capped, and the oldest falls off the end', () => {
  const full = Array.from({ length: RECENT_LIMIT }, (_, i) => `p${i}`)
  const after = withRecent(full, 'new')
  assert.equal(after.length, RECENT_LIMIT)
  assert.equal(after[0], 'new')
  assert.equal(after.includes(`p${RECENT_LIMIT - 1}`), false)
})

// ── The store ───────────────────────────────────────────────────

test('each tree has its own key, so a person id never leaks between trees', () => {
  assert.notEqual(recentKey('tree-a'), recentKey('tree-b'))
  const storage = fakeStorage()
  const store = localRecentStore(() => storage)
  store.remember('tree-a', 'ann')
  assert.deepEqual(store.read('tree-a'), ['ann'])
  assert.deepEqual(store.read('tree-b'), [])
})

test('what was remembered is still there on the next read', () => {
  const storage = fakeStorage()
  const store = localRecentStore(() => storage)
  store.remember('t', 'ann')
  store.remember('t', 'bob')
  assert.deepEqual(localRecentStore(() => storage).read('t'), ['bob', 'ann'])
})

test('remembering hands back the list it produced, so the caller need not read again', () => {
  const store = localRecentStore(() => fakeStorage())
  assert.deepEqual(store.remember('t', 'ann'), ['ann'])
})

test('a store that refuses to read gives no recents rather than throwing', () => {
  assert.deepEqual(localRecentStore(refusingStorage).read('t'), [])
})

test('a store that refuses to write leaves the caller none the wiser', () => {
  assert.deepEqual(localRecentStore(refusingStorage).remember('t', 'ann'), ['ann'])
})

test('a browser with no storage at all is not an error', () => {
  const store = localRecentStore(() => null)
  assert.deepEqual(store.read('t'), [])
  assert.deepEqual(store.remember('t', 'ann'), ['ann'])
})

test('a stored value that is not a list of ids is read as no recents', () => {
  for (const junk of ['{}', '[1,2]', 'oops', '"ann"', 'null']) {
    const store = localRecentStore(() => fakeStorage({ [recentKey('t')]: junk }))
    assert.deepEqual(store.read('t'), [], `${junk} should read as no recents`)
  }
})

test('a stored list is trimmed to the cap, however long it arrived', () => {
  const tooMany = JSON.stringify(Array.from({ length: 50 }, (_, i) => `p${i}`))
  const store = localRecentStore(() => fakeStorage({ [recentKey('t')]: tooMany }))
  assert.equal(store.read('t').length, RECENT_LIMIT)
})
