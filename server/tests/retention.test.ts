import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import {
  createRetention,
  parseRetentionMode,
  retentionCutoff,
  type RetentionOptions,
} from '../src/workers/retention.js'
import { createMemoryRetentionStore, type MemoryRetentionStore } from './fakes/memoryRetentionStore.js'
import { deniedLease, failOpenLease } from './fakes/fakeLease.js'

const NOW = new Date('2026-12-01T12:00:00.000Z')
const DAY = 24 * 60 * 60 * 1000
const daysAgo = (days: number) => new Date(NOW.getTime() - days * DAY)

function harness(store: MemoryRetentionStore, over: Partial<RetentionOptions> = {}) {
  const lines: string[] = []
  const retention = createRetention({
    store,
    lease: failOpenLease,
    mode: 'on',
    clock: () => NOW,
    retentionDays: 30,
    log: (line) => lines.push(line),
    ...over,
  })
  return { retention, lines }
}

describe('retention', () => {
  it('keeps exactly the window: the cutoff is retentionDays before now', () => {
    assert.deepEqual(retentionCutoff(NOW, 30), daysAgo(30))
  })

  it('deletes processed events from before the window and keeps everything else', async () => {
    const store = createMemoryRetentionStore([
      { id: 'old-done', status: 'PROCESSED', createdAt: daysAgo(31) },
      { id: 'new-done', status: 'PROCESSED', createdAt: daysAgo(29) },
      { id: 'old-pending', status: 'PENDING', createdAt: daysAgo(90) },
      { id: 'old-failed', status: 'FAILED', createdAt: daysAgo(90) },
    ])

    await harness(store).retention.runCycle()

    assert.deepEqual(
      store.events.map((e) => e.id),
      ['new-done', 'old-pending', 'old-failed'],
    )
  })

  it('deletes an old photo only once nothing in the window names it', async () => {
    const store = createMemoryRetentionStore(
      [
        // The only mention of 'replaced' is old history, which goes first.
        { id: 'e1', status: 'PROCESSED', createdAt: daysAgo(60), names: ['replaced'] },
        // A person deleted last week: their snapshot still points at 'in-snapshot'.
        { id: 'e2', status: 'PROCESSED', createdAt: daysAgo(7), names: ['in-snapshot'] },
      ],
      [
        { id: 'replaced', createdAt: daysAgo(60) },
        { id: 'in-snapshot', createdAt: daysAgo(60) },
        { id: 'shown', createdAt: daysAgo(60), shown: true },
        { id: 'fresh-upload', createdAt: daysAgo(1) },
      ],
    )

    await harness(store).retention.runCycle()

    assert.deepEqual(store.calls, ['pruneEvents', 'prunePhotos'], 'events go before photos are judged')
    assert.deepEqual(
      store.photos.map((p) => p.id),
      ['in-snapshot', 'shown', 'fresh-upload'],
    )
  })

  it('logs what it deleted', async () => {
    const store = createMemoryRetentionStore(
      [{ id: 'e1', status: 'PROCESSED', createdAt: daysAgo(40) }],
      [{ id: 'ph', createdAt: daysAgo(40) }],
    )
    const { retention, lines } = harness(store)

    await retention.runCycle()

    assert.ok(lines.some((l) => l.includes('deleted 1 event ')), lines.join('\n'))
    assert.ok(lines.some((l) => l.includes('deleted 1 unreferenced photo')), lines.join('\n'))
  })

  it('in dry-run only counts, and says so every cycle', async () => {
    const store = createMemoryRetentionStore(
      [{ id: 'e1', status: 'PROCESSED', createdAt: daysAgo(40), names: ['ph'] }],
      [{ id: 'ph', createdAt: daysAgo(40) }],
    )
    const { retention, lines } = harness(store, { mode: 'dry-run' })

    await retention.runCycle()

    assert.equal(store.events.length, 1)
    assert.equal(store.photos.length, 1)
    assert.ok(!store.calls.some((c) => c.startsWith('prune')), store.calls.join(','))
    // The photo counts as prunable because the only event naming it would go too.
    assert.match(lines.join('\n'), /dry-run: would delete 1 event and 1 photo/)
  })

  it('does nothing when off', async () => {
    const store = createMemoryRetentionStore([{ id: 'e1', status: 'PROCESSED', createdAt: daysAgo(40) }])

    await harness(store, { mode: 'off' }).retention.runCycle()

    assert.deepEqual(store.calls, [])
    assert.equal(store.events.length, 1)
  })

  it('does nothing while another instance holds the lease', async () => {
    const store = createMemoryRetentionStore([{ id: 'e1', status: 'PROCESSED', createdAt: daysAgo(40) }])

    await harness(store, { lease: deniedLease }).retention.runCycle()

    assert.deepEqual(store.calls, [])
  })

  it('still prunes photos when pruning events fails, and logs the failure', async () => {
    const store = createMemoryRetentionStore([], [{ id: 'ph', createdAt: daysAgo(40) }])
    store.failing.add('pruneEvents')
    const { retention, lines } = harness(store)

    await retention.runCycle()

    assert.equal(store.photos.length, 0)
    assert.match(lines.join('\n'), /pruning events failed/)
  })

  it('refuses a window of zero days, which would prune delete snapshots as they are written', () => {
    const store = createMemoryRetentionStore()
    assert.throws(() => harness(store, { retentionDays: 0 }), /HISTORY_RETENTION_DAYS/)
    assert.throws(() => harness(store, { retentionDays: Number.NaN }), /HISTORY_RETENTION_DAYS/)
  })
})

describe('parseRetentionMode', () => {
  it('reads unset as on, and accepts the three modes', () => {
    assert.equal(parseRetentionMode(undefined), 'on')
    assert.equal(parseRetentionMode('dry-run'), 'dry-run')
    assert.equal(parseRetentionMode(' off '), 'off')
  })

  it('refuses anything else, empty included, naming the setting', () => {
    for (const raw of ['', 'yes', 'dryrun']) {
      assert.throws(() => parseRetentionMode(raw), /RETENTION_MODE/, JSON.stringify(raw))
    }
  })
})
