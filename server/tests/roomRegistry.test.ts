import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { createRoomRegistry } from '../src/ws/roomRegistry.js'

interface FakeRoom {
  treeId: string
  serial: number
}

/**
 * A counting fake at the registry's load seam. Every assertion below is about
 * room lifetime, so nothing here touches Yjs, Postgres, Redis or a socket.
 */
function harness(opts: { evictAfterMs?: number; maxResident?: number; resolveManually?: boolean } = {}) {
  let serial = 0
  const loads: string[] = []
  const unloads: Array<{ treeId: string; room: FakeRoom }> = []
  const discards: Array<{ treeId: string; room: FakeRoom }> = []
  const gates: Array<() => void> = []

  const registry = createRoomRegistry<FakeRoom>({
    load: async (treeId) => {
      loads.push(treeId)
      const room: FakeRoom = { treeId, serial: ++serial }
      if (opts.resolveManually) {
        await new Promise<void>((resolve) => gates.push(resolve))
      } else {
        // At least one turn of the loop, the way two database round trips are.
        await Promise.resolve()
      }
      return room
    },
    unload: (treeId, room) => unloads.push({ treeId, room }),
    discard: (treeId, room) => discards.push({ treeId, room }),
    evictAfterMs: opts.evictAfterMs ?? 3000,
    maxResident: opts.maxResident ?? 200,
  })

  return { registry, loads, unloads, discards, openGates: () => gates.splice(0).forEach((open) => open()) }
}

describe('room registry', () => {
  it('loads once for callers that arrive together on a cold tree', async () => {
    const { registry, loads } = harness()

    const rooms = await Promise.all(Array.from({ length: 200 }, () => registry.acquire('t1')))

    assert.deepEqual(loads, ['t1'], 'one load for 200 simultaneous joins')
    assert.equal(registry.stats().held, 200)
    for (const room of rooms) assert.equal(room, rooms[0], 'every caller got the same room')
  })

  it('keeps trees apart', async () => {
    const { registry, loads } = harness()

    const [a, b] = await Promise.all([registry.acquire('t1'), registry.acquire('t2')])

    assert.deepEqual(loads.sort(), ['t1', 't2'])
    assert.notEqual(a, b)
    assert.equal(registry.stats().resident, 2)
  })

  it('unloads a room once its last holder leaves and the idle window passes', async (t) => {
    t.mock.timers.enable({ apis: ['setTimeout'] })
    const { registry, unloads } = harness({ evictAfterMs: 3000 })

    const room = await registry.acquire('t1')
    await registry.acquire('t1')

    registry.release('t1')
    t.mock.timers.tick(5000)
    assert.deepEqual(unloads, [], 'still held by the second socket')

    registry.release('t1')
    t.mock.timers.tick(2999)
    assert.deepEqual(unloads, [], 'inside the reconnect window')

    t.mock.timers.tick(1)
    assert.deepEqual(unloads, [{ treeId: 't1', room }])
    assert.equal(registry.stats().resident, 0)
    assert.equal(registry.peek('t1'), undefined)
  })

  it('reuses the room when a reconnect lands inside the idle window', async (t) => {
    t.mock.timers.enable({ apis: ['setTimeout'] })
    const { registry, loads, unloads } = harness({ evictAfterMs: 3000 })

    const first = await registry.acquire('t1')
    registry.release('t1')
    t.mock.timers.tick(2000)

    const again = await registry.acquire('t1')
    t.mock.timers.tick(10_000)

    assert.equal(again, first, 'same room, not a reload')
    assert.deepEqual(loads, ['t1'])
    assert.deepEqual(unloads, [], 'eviction was cancelled, not deferred')
  })

  it('never unloads a room that replaced the one its timer was armed for', async (t) => {
    t.mock.timers.enable({ apis: ['setTimeout'] })
    const { registry, unloads } = harness({ evictAfterMs: 3000 })

    const first = await registry.acquire('t1')
    registry.release('t1')
    t.mock.timers.tick(3000)
    assert.deepEqual(unloads, [{ treeId: 't1', room: first }])

    // A fresh room under the same key. The expired timer must not touch it.
    const second = await registry.acquire('t1')
    t.mock.timers.tick(10_000)

    assert.notEqual(second, first)
    assert.equal(registry.peek('t1'), second)
    assert.equal(unloads.length, 1)
  })

  it('retries after a failed load instead of caching the failure', async () => {
    let attempts = 0
    const registry = createRoomRegistry<FakeRoom>({
      load: async (treeId) => {
        attempts += 1
        if (attempts === 1) throw new Error('postgres is down')
        return { treeId, serial: attempts }
      },
      unload: () => {},
      discard: () => {},
      evictAfterMs: 3000,
      maxResident: 200,
    })

    await assert.rejects(() => registry.acquire('t1'), /postgres is down/)
    assert.equal(registry.peek('t1'), undefined, 'no half-built room left behind')

    const room = await registry.acquire('t1')
    assert.equal(room.serial, 2)
    assert.equal(attempts, 2)
  })

  it('shares one failure with every caller waiting on that load', async () => {
    let attempts = 0
    const registry = createRoomRegistry<FakeRoom>({
      load: async () => {
        attempts += 1
        await Promise.resolve()
        throw new Error('postgres is down')
      },
      unload: () => {},
      discard: () => {},
      evictAfterMs: 3000,
      maxResident: 200,
    })

    const results = await Promise.allSettled([registry.acquire('t1'), registry.acquire('t1')])

    assert.equal(attempts, 1)
    assert.deepEqual(
      results.map((r) => r.status),
      ['rejected', 'rejected'],
    )
  })

  it('peek never loads', async () => {
    const { registry, loads } = harness()

    assert.equal(registry.peek('t1'), undefined)
    assert.deepEqual(loads, [])

    const room = await registry.acquire('t1')
    assert.equal(registry.peek('t1'), room)
    assert.deepEqual(loads, ['t1'])
  })

  it('evicts idle rooms to stay under the ceiling, and holds on to the rest', async (t) => {
    t.mock.timers.enable({ apis: ['setTimeout'] })
    const { registry, unloads } = harness({ maxResident: 2, evictAfterMs: 60_000 })

    await registry.acquire('idle-first')
    registry.release('idle-first')
    await registry.acquire('idle-second')
    registry.release('idle-second')
    await registry.acquire('held')

    assert.deepEqual(unloads.map((u) => u.treeId), ['idle-first'], 'longest-idle went first')
    assert.equal(registry.stats().resident, 2)
    assert.notEqual(registry.peek('held'), undefined)
    assert.notEqual(registry.peek('idle-second'), undefined)
  })

  it('never evicts a held room to meet the ceiling', async () => {
    const { registry, unloads } = harness({ maxResident: 1 })

    await registry.acquire('t1')
    await registry.acquire('t2')
    await registry.acquire('t3')

    assert.deepEqual(unloads, [], 'all three still have a socket')
    assert.equal(registry.stats().resident, 3)
  })

  it('ignores a release from a caller that never held the room', async () => {
    const { registry, unloads } = harness()

    registry.release('never-loaded')
    const room = await registry.acquire('t1')
    registry.release('t1')
    registry.release('t1')

    assert.equal(registry.stats().held, 0)
    assert.equal(registry.peek('t1'), room, 'the extra release did not drop it early')
    assert.deepEqual(unloads, [])
  })

  it('hands the same room to a caller that arrives mid-load', async () => {
    const { registry, loads, openGates } = harness({ resolveManually: true })

    const first = registry.acquire('t1')
    const second = registry.acquire('t1')
    openGates()

    assert.equal(await first, await second)
    assert.deepEqual(loads, ['t1'])
    assert.equal(registry.stats().held, 2)
  })

  it('reports what it is holding', async () => {
    const { registry } = harness()

    assert.deepEqual(registry.stats(), { resident: 0, held: 0 })
    await registry.acquire('t1')
    await registry.acquire('t1')
    await registry.acquire('t2')
    assert.deepEqual(registry.stats(), { resident: 2, held: 3 })
  })
})

describe('discarding a room', () => {
  it('drops a room its holders are still in, without unloading it', async () => {
    const { registry, unloads, discards } = harness()
    const room = await registry.acquire('t1')
    await registry.acquire('t1')

    registry.discard('t1')

    assert.deepEqual(discards, [{ treeId: 't1', room }])
    assert.deepEqual(unloads, [], 'unloading saves, and there is no tree left to save into')
    assert.equal(registry.peek('t1'), undefined)
    assert.deepEqual(registry.stats(), { resident: 0, held: 0 })
  })

  it('cancels the eviction an idle room was waiting on', async (t) => {
    t.mock.timers.enable({ apis: ['setTimeout'] })
    const { registry, unloads, discards } = harness({ evictAfterMs: 3000 })
    await registry.acquire('t1')
    registry.release('t1')

    registry.discard('t1')
    t.mock.timers.tick(10_000)

    assert.equal(discards.length, 1)
    assert.deepEqual(unloads, [], 'the timer armed before the discard never fired')
  })

  it('ignores the releases still to come from the sockets it dropped', async (t) => {
    t.mock.timers.enable({ apis: ['setTimeout'] })
    const { registry, unloads, discards } = harness({ evictAfterMs: 3000 })
    await registry.acquire('t1')
    await registry.acquire('t1')

    registry.discard('t1')
    registry.release('t1')
    registry.release('t1')
    t.mock.timers.tick(10_000)

    assert.equal(discards.length, 1)
    assert.deepEqual(unloads, [])
    assert.deepEqual(registry.stats(), { resident: 0, held: 0 })
  })

  it('does nothing for a tree with no room here', () => {
    const { registry, discards } = harness()

    registry.discard('never-loaded')

    assert.deepEqual(discards, [])
  })

  it('sends the next caller through load, which is what can refuse them', async () => {
    const { registry, loads } = harness()
    const first = await registry.acquire('t1')

    registry.discard('t1')
    const second = await registry.acquire('t1')

    assert.deepEqual(loads, ['t1', 't1'])
    assert.notEqual(second, first)
  })
})
