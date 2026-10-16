import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { createWalDrain } from '../src/workers/walDrain.js'
import { createMemoryWal } from './fakes/memoryWal.js'
import { createFakeLeases, deniedLease, failOpenLease } from './fakes/fakeLease.js'

const drainWith = (store = createMemoryWal(), lease = failOpenLease, over = {}) =>
  createWalDrain({ store, lease, treesPerCycle: 8, eventsPerTree: 50, ...over })

describe('WAL drain', () => {
  it('applies each event exactly once when two instances contend for the lease', async () => {
    const wal = createMemoryWal()
    wal.add('t1', { kind: 'PERSON_CREATE' })
    wal.add('t1', { kind: 'PERSON_UPDATE' })
    const [leaseA, leaseB] = createFakeLeases(2)

    await Promise.all([
      drainWith(wal, leaseA).runCycle(),
      drainWith(wal, leaseB).runCycle(),
    ])

    assert.deepEqual(wal.applied, ['e1', 'e2'], 'no event applied twice')
    assert.deepEqual(wal.failed, [])
  })

  it('does nothing at all without the lease', async () => {
    const wal = createMemoryWal()
    wal.add('t1', { kind: 'PERSON_CREATE' })

    await drainWith(wal, deniedLease).runCycle()

    assert.deepEqual(wal.applied, [])
    assert.deepEqual(wal.touched, [])
    assert.equal(wal.row('e1')?.status, 'PENDING', 'left for whoever holds the lease')
  })

  it('drains a fail-open lease, which is what an unreachable Redis becomes', async () => {
    const wal = createMemoryWal()
    wal.add('t1', { kind: 'PERSON_CREATE' })

    await drainWith(wal, failOpenLease).runCycle()

    assert.deepEqual(wal.applied, ['e1'])
  })

  it('keeps each tree in createdAt order while draining trees together', async () => {
    const wal = createMemoryWal()
    // Interleaved on the way in, so insertion order alone would not sort them.
    const a1 = wal.add('t1', {}, 1)
    const b1 = wal.add('t2', {}, 2)
    const a2 = wal.add('t1', {}, 3)
    const b2 = wal.add('t2', {}, 4)

    await drainWith(wal).runCycle()

    const order = wal.applied
    assert.ok(order.indexOf(a1) < order.indexOf(a2), 't1 in order')
    assert.ok(order.indexOf(b1) < order.indexOf(b2), 't2 in order')
    assert.equal(order.length, 4)
  })

  it('parks a failing event and carries on with the ones behind it', async () => {
    const wal = createMemoryWal()
    wal.add('t1', {}, 1)
    wal.add('t1', {}, 2)
    wal.add('t1', {}, 3)
    wal.failOn('e2', 'malformed payload')

    await drainWith(wal).runCycle()

    assert.deepEqual(wal.applied, ['e1', 'e3'])
    assert.equal(wal.row('e2')?.status, 'FAILED')
    assert.match(wal.failed[0].reason, /malformed payload/)
  })

  it('bumps the tree once per batch, not once per event', async () => {
    const wal = createMemoryWal()
    wal.add('t1', {})
    wal.add('t1', {})
    wal.add('t1', {})
    wal.add('t2', {})

    await drainWith(wal).runCycle()

    assert.deepEqual(wal.touched.filter((t) => t === 't1'), ['t1'])
    assert.deepEqual(wal.touched.filter((t) => t === 't2'), ['t2'])
  })

  it('does not bump a tree whose every event failed', async () => {
    const wal = createMemoryWal()
    wal.add('t1', {})
    wal.failOn('e1', 'nope')

    await drainWith(wal).runCycle()

    assert.deepEqual(wal.touched, [])
  })

  it('takes the longest-waiting trees when there are more than a cycle allows', async () => {
    const wal = createMemoryWal()
    wal.add('oldest', {}, 1)
    wal.add('middle', {}, 2)
    wal.add('newest', {}, 3)

    await drainWith(wal, failOpenLease, { treesPerCycle: 2 }).runCycle()

    assert.deepEqual(wal.touched.sort(), ['middle', 'oldest'])
    assert.equal(wal.row('e3')?.status, 'PENDING', 'newest waits for the next cycle')
  })

  it('caps how much of one tree a single cycle drains', async () => {
    const wal = createMemoryWal()
    for (let i = 0; i < 5; i++) wal.add('t1', {})

    const drain = drainWith(wal, failOpenLease, { eventsPerTree: 2 })
    await drain.runCycle()
    assert.deepEqual(wal.applied, ['e1', 'e2'])

    await drain.runCycle()
    assert.deepEqual(wal.applied, ['e1', 'e2', 'e3', 'e4'])
  })

  it('is a no-op on an empty WAL', async () => {
    const wal = createMemoryWal()

    await drainWith(wal).runCycle()

    assert.deepEqual(wal.applied, [])
    assert.deepEqual(wal.touched, [])
  })
})
