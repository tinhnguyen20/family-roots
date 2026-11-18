/**
 * Whether the family view's switches are on, as remembered on this device.
 *
 * Pure but for the Storage it is handed, which the tests supply, as in
 * ./guidesVisibility.test.ts.
 *
 * Usage: npm test
 */

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { localFamilyViewSwitchesStore } from './familyViewSwitches'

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

const refusing = (): Storage => {
  throw new Error('storage is disabled')
}

test('both off until turned on', () => {
  assert.deepEqual(localFamilyViewSwitchesStore(() => fakeStorage()).read(), { grandparents: false, partners: false })
})

test('what was written is what is read back, by another store on the same storage', () => {
  const storage = fakeStorage()
  localFamilyViewSwitchesStore(() => storage).write({ grandparents: true, partners: false })
  assert.deepEqual(localFamilyViewSwitchesStore(() => storage).read(), { grandparents: true, partners: false })
})

test('anything unreadable reads as off', () => {
  for (const value of ['not json', '"true"', '{"grandparents":"yes","partners":1}', 'null']) {
    const store = localFamilyViewSwitchesStore(() => fakeStorage({ 'family-roots.familyViewSwitches': value }))
    assert.deepEqual(store.read(), { grandparents: false, partners: false }, value)
  }
})

test('a storage that refuses reads as off and takes a write without throwing', () => {
  const store = localFamilyViewSwitchesStore(refusing)
  assert.deepEqual(store.read(), { grandparents: false, partners: false })
  assert.doesNotThrow(() => store.write({ grandparents: true, partners: true }))
})
