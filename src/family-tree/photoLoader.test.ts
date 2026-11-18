/**
 * Photo loader tests.
 *
 * Every portrait slot in an editor asks one loader for its photo. These pin
 * what that loader promises the slots (docs/specs/person-photos.md, "Loading
 * photos in the client"): each address is fetched once however many slots ask,
 * no more than a few fetches run at once, a photo that will not load leaves the
 * slot on its initial, and closing the editor releases everything it held.
 *
 * The fetch and the object URLs are handed in, so these run in plain Node.
 *
 * Usage: npm test
 */

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createPhotoLoader, MAX_PHOTO_FETCHES } from './photoLoader'

const A = '/trees/t1/photos/a'
const B = '/trees/t1/photos/b'

/** A fetch the test answers by hand, one address at a time. */
function fakeFetch() {
  const pending = new Map<string, { resolve: (blob: Blob) => void; reject: (err: Error) => void }[]>()
  const calls: string[] = []
  const fetchBlob = (address: string) =>
    new Promise<Blob>((resolve, reject) => {
      calls.push(address)
      pending.set(address, [...(pending.get(address) ?? []), { resolve, reject }])
    })
  const settle = async (address: string, outcome: 'ok' | 'fail') => {
    const waiting = pending.get(address) ?? []
    pending.delete(address)
    for (const w of waiting) {
      if (outcome === 'ok') w.resolve(new Blob([address], { type: 'image/jpeg' }))
      else w.reject(new Error('404'))
    }
    // Let the loader's own continuations run.
    await new Promise((r) => setTimeout(r, 0))
  }
  return { fetchBlob, calls, settle, inFlight: () => [...pending.keys()] }
}

/** Object URLs a test can count: minted in order, and which are still held. */
function fakeUrls() {
  let n = 0
  const live = new Set<string>()
  return {
    createObjectURL: () => {
      const url = `blob:photo-${++n}`
      live.add(url)
      return url
    },
    revokeObjectURL: (url: string) => void live.delete(url),
    held: () => [...live],
  }
}

test('an address asked for by many slots is fetched once, and every slot gets the same photo', async () => {
  const net = fakeFetch()
  const loader = createPhotoLoader({ fetchBlob: net.fetchBlob, ...fakeUrls() })

  loader.load(A)
  loader.load(A)
  loader.load(A)
  assert.deepEqual(net.calls, [A])
  assert.equal(loader.peek(A), null, 'nothing to show until it arrives')

  await net.settle(A, 'ok')
  assert.equal(loader.peek(A), 'blob:photo-1')

  // Asked again later, for the life of the editor: still the one fetch.
  loader.load(A)
  assert.deepEqual(net.calls, [A])
  assert.equal(loader.peek(A), 'blob:photo-1')
})

test('no more than six reads run at once; the rest wait their turn, in the order they were asked', async () => {
  assert.equal(MAX_PHOTO_FETCHES, 6)
  const net = fakeFetch()
  const loader = createPhotoLoader({ fetchBlob: net.fetchBlob, ...fakeUrls() })
  const addresses = Array.from({ length: 9 }, (_, i) => `/trees/t1/photos/p${i}`)

  for (const address of addresses) loader.load(address)
  assert.deepEqual(net.calls, addresses.slice(0, 6))

  // One finishing, well or badly, lets the next one go.
  await net.settle(addresses[0], 'ok')
  assert.deepEqual(net.calls, addresses.slice(0, 7))
  await net.settle(addresses[1], 'fail')
  assert.deepEqual(net.calls, addresses.slice(0, 8))
  assert.equal(net.inFlight().length, 6)

  for (const address of addresses.slice(2)) await net.settle(address, 'ok')
  assert.deepEqual(net.calls, addresses)
  assert.equal(net.inFlight().length, 0)
})

test('a photo that will not load leaves its slot on the initial, and is not asked for again', async () => {
  const net = fakeFetch()
  const loader = createPhotoLoader({ fetchBlob: net.fetchBlob, ...fakeUrls() })

  loader.load(A)
  await net.settle(A, 'fail')
  assert.equal(loader.peek(A), null)

  loader.load(A)
  assert.deepEqual(net.calls, [A])
  assert.equal(loader.peek(A), null)
})

test('slots listening hear each photo that arrives, and stop hearing once they let go', async () => {
  const net = fakeFetch()
  const loader = createPhotoLoader({ fetchBlob: net.fetchBlob, ...fakeUrls() })
  let heard = 0
  const stop = loader.subscribe(() => heard++)

  loader.load(A)
  loader.load(B)
  const before = loader.loaded()
  await net.settle(A, 'ok')
  assert.equal(heard, 1)
  assert.notEqual(loader.loaded(), before, 'a new snapshot when a photo arrives')
  assert.deepEqual([...loader.loaded()], [[A, 'blob:photo-1']])

  stop()
  await net.settle(B, 'ok')
  assert.equal(heard, 1)
  assert.equal(loader.peek(B), 'blob:photo-2')
})

test('closing the editor lets every photo go, and holds none that arrive afterwards', async () => {
  const net = fakeFetch()
  const urls = fakeUrls()
  const loader = createPhotoLoader({ fetchBlob: net.fetchBlob, ...urls })
  let heard = 0
  loader.subscribe(() => heard++)
  const queued = Array.from({ length: 6 }, (_, i) => `/trees/t1/photos/q${i}`)

  loader.load(A)
  await net.settle(A, 'ok')
  loader.load(B)
  for (const address of queued) loader.load(address)
  assert.equal(net.calls.length, 7, 'A, B and five of the six; the sixth is waiting')

  assert.deepEqual(urls.held(), ['blob:photo-1'])
  loader.close()
  assert.deepEqual(urls.held(), [])
  assert.equal(loader.peek(A), null)

  // B was in flight when the editor closed: nobody is left to show it.
  await net.settle(B, 'ok')
  assert.deepEqual(urls.held(), [])
  assert.equal(loader.peek(B), null)
  assert.equal(heard, 1)

  // Nothing waiting starts, and nothing new is asked for.
  for (const address of queued) await net.settle(address, 'ok')
  loader.load('/trees/t1/photos/late')
  assert.equal(net.calls.length, 7)
  assert.deepEqual(urls.held(), [])
})
