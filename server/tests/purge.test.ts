import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { createPurge, parsePurgeMode, startPurge, type PurgeOptions, type PurgeStore } from '../src/workers/purge.js'
import { confirmByFrom } from '../src/lib/confirmByDay.js'
import type { DrainLease } from '../src/workers/walDrain.js'
import { createMemoryPurgeStore, type MemoryPurgeStore } from './fakes/memoryPurgeStore.js'
import { deniedLease, failOpenLease } from './fakes/fakeLease.js'

const NOW = new Date('2026-12-01T12:00:00.000Z')
const DAY = 24 * 60 * 60 * 1000
/** A moment `days` from NOW; negative is the past. */
const daysFromNow = (days: number) => new Date(NOW.getTime() + days * DAY)
/** When an account due for purging was sent its reminder: a week before a date a day ago. */
const REMINDED = daysFromNow(-8)

/** Everything a cycle touches outside the store, recorded. */
function harness(store: MemoryPurgeStore, over: Partial<PurgeOptions> = {}) {
  const lines: string[] = []
  const reminded: string[] = []
  const closed: string[][] = []
  const purge = createPurge({
    store,
    lease: failOpenLease,
    mode: 'on',
    clock: () => NOW,
    sendReminder: async (account) => {
      reminded.push(account.id)
    },
    onTreesDeleted: async (treeIds) => {
      closed.push(treeIds)
    },
    log: (line) => lines.push(line),
    ...over,
  })
  return { purge, lines, reminded, closed }
}

describe('purge', () => {
  it('purges an unconfirmed account with no phone past its date, together with every tree it owns', async () => {
    const store = createMemoryPurgeStore()
    store.addAccount({ id: 'a1', phone: null, emailConfirmedAt: null, confirmBy: daysFromNow(-1), reminderSentAt: REMINDED })
    store.addTree({ id: 't1', ownerId: 'a1', people: 3 })
    store.addTree({ id: 't2', ownerId: 'a1', people: 0 })

    await harness(store).purge.runCycle()

    assert.equal(store.account('a1'), undefined, 'the account is gone')
    assert.equal(store.tree('t1'), undefined, 'its first tree is gone')
    assert.equal(store.tree('t2'), undefined, 'its empty tree is gone too')
  })

  it('hands the deleted trees over for their live rooms to close, once they are gone', async () => {
    const store = createMemoryPurgeStore()
    store.addAccount({ id: 'a1', confirmBy: daysFromNow(-1), reminderSentAt: REMINDED })
    store.addTree({ id: 't1', ownerId: 'a1' })
    store.addTree({ id: 't2', ownerId: 'a1' })
    const handed: Array<{ treeIds: string[]; stillStored: string[] }> = []

    await harness(store, {
      onTreesDeleted: async (treeIds) => {
        handed.push({ treeIds, stillStored: treeIds.filter((id) => store.tree(id)) })
      },
    }).purge.runCycle()

    assert.deepEqual(handed, [{ treeIds: ['t1', 't2'], stillStored: [] }])
  })

  it('logs one line per deleted account: its id, and each tree with how many people it held', async () => {
    const store = createMemoryPurgeStore()
    store.addAccount({ id: 'a1', confirmBy: daysFromNow(-1), reminderSentAt: REMINDED })
    store.addTree({ id: 't1', ownerId: 'a1', people: 3 })
    store.addTree({ id: 't2', ownerId: 'a1', people: 0 })
    store.addAccount({ id: 'a2', confirmBy: daysFromNow(-2), reminderSentAt: REMINDED })
    store.addAccount({ id: 'kept', confirmBy: daysFromNow(3) })
    const { purge, lines } = harness(store)

    await purge.runCycle()

    assert.deepEqual(lines, [
      '[purge] deleted account a1: trees t1(3), t2(0)',
      '[purge] deleted account a2: no trees',
    ])
  })

  it('never purges an account that was not sent its reminder, however long past its date', async () => {
    const store = createMemoryPurgeStore()
    store.addAccount({ id: 'unreminded', confirmBy: daysFromNow(-40) })
    store.addTree({ id: 't1', ownerId: 'unreminded', people: 4 })
    // Email is down: every reminder fails.
    const { purge } = harness(store, { sendReminder: async () => { throw new Error('smtp unavailable') } })

    await purge.runCycle()
    await purge.runCycle()

    assert.ok(store.account('unreminded'))
    assert.ok(store.tree('t1'))
  })

  it('purges an account whose date is exactly now', async () => {
    const store = createMemoryPurgeStore()
    store.addAccount({ id: 'a1', confirmBy: NOW, reminderSentAt: REMINDED })

    await harness(store).purge.runCycle()

    assert.equal(store.account('a1'), undefined)
  })

  describe('spares', () => {
    it('an account whose date is not yet reached', async () => {
      const store = createMemoryPurgeStore()
      store.addAccount({ id: 'a1', phone: null, emailConfirmedAt: null, confirmBy: daysFromNow(1) })
      store.addTree({ id: 't1', ownerId: 'a1', people: 2 })

      await harness(store).purge.runCycle()

      assert.ok(store.account('a1'), 'the account stays')
      assert.ok(store.tree('t1'), 'its tree stays')
    })

    it('an account with a confirmed email', async () => {
      const store = createMemoryPurgeStore()
      store.addAccount({
        id: 'a1',
        phone: null,
        emailConfirmedAt: daysFromNow(-5),
        confirmBy: daysFromNow(-1),
      })
      store.addTree({ id: 't1', ownerId: 'a1', people: 2 })

      await harness(store).purge.runCycle()

      assert.ok(store.account('a1'), 'the account stays')
      assert.ok(store.tree('t1'), 'its tree stays')
    })

    it('an account with a phone', async () => {
      const store = createMemoryPurgeStore()
      store.addAccount({
        id: 'a1',
        phone: '+15559990041',
        emailConfirmedAt: null,
        confirmBy: daysFromNow(-1),
      })
      store.addTree({ id: 't1', ownerId: 'a1', people: 2 })

      await harness(store).purge.runCycle()

      assert.ok(store.account('a1'), 'the account stays')
      assert.ok(store.tree('t1'), 'its tree stays')
    })

    it('an account with no confirm-by date and every other field set as for a purge', async () => {
      const store = createMemoryPurgeStore()
      store.addAccount({ id: 'a1', phone: null, emailConfirmedAt: null, confirmBy: null })
      store.addTree({ id: 't1', ownerId: 'a1', people: 2 })

      await harness(store).purge.runCycle()

      assert.ok(store.account('a1'), 'the account stays')
      assert.ok(store.tree('t1'), 'its tree stays')
    })

    it('a tree the purged account only joined, and takes just the membership', async () => {
      const store = createMemoryPurgeStore()
      store.addAccount({ id: 'owner', phone: '+15559990042' })
      store.addAccount({ id: 'joiner', confirmBy: daysFromNow(-1), reminderSentAt: REMINDED })
      store.addTree({ id: 'family', ownerId: 'owner', people: 12, members: ['owner', 'joiner'] })
      const { purge, closed } = harness(store)

      await purge.runCycle()

      assert.equal(store.account('joiner'), undefined, 'the joiner is purged')
      assert.deepEqual(
        store.tree('family'),
        { id: 'family', ownerId: 'owner', people: 12, members: ['owner'] },
        'the tree and its people stay; only the membership goes',
      )
      assert.deepEqual(closed, [], 'no live room is closed')
    })
  })

  it('spares an account that confirms between being selected and being locked', async () => {
    const store = createMemoryPurgeStore()
    store.addAccount({ id: 'a1', confirmBy: daysFromNow(-1), reminderSentAt: REMINDED })
    store.addTree({ id: 't1', ownerId: 'a1', people: 4 })
    // Lands after the candidate list was read, before the row lock: the confirm route's
    // one write, which sets the confirmed time and clears the date together.
    store.beforeLock('a1', () => store.update('a1', { emailConfirmedAt: NOW, confirmBy: null }))
    const { purge, lines, closed } = harness(store)

    await purge.runCycle()

    assert.ok(store.account('a1'), 'the re-check under the lock wins')
    assert.ok(store.tree('t1'), 'its tree stays')
    assert.deepEqual(lines, [], 'nothing is reported deleted')
    assert.deepEqual(closed, [], 'no live room is closed')
  })

  it('carries on past an account that fails to purge, which is tried again next cycle', async () => {
    const store = createMemoryPurgeStore()
    store.addAccount({ id: 'stuck', confirmBy: daysFromNow(-2), reminderSentAt: REMINDED })
    store.addAccount({ id: 'due', confirmBy: daysFromNow(-1), reminderSentAt: REMINDED })
    store.addAccount({ id: 'soon', confirmBy: daysFromNow(3) })
    store.failOn('stuck', 'deadlock detected')
    const { purge, lines, reminded } = harness(store)

    await purge.runCycle()

    assert.ok(store.account('stuck'), 'rolled back, still there')
    assert.equal(store.account('due'), undefined, 'the next account is still purged')
    assert.deepEqual(reminded, ['soon'], 'reminders still go')
    assert.deepEqual(lines, [
      '[purge] failed to purge account stuck: Error: deadlock detected',
      '[purge] deleted account due: no trees',
    ])

    await purge.runCycle()

    assert.equal(store.account('stuck'), undefined)
  })

  it('moves nobody’s date, so changing the grace setting cannot move one either', async () => {
    // The core only reads confirm-by dates; the grace setting is applied at sign-up and
    // nowhere here. Every account the cycle spares keeps the date it was shown.
    const store = createMemoryPurgeStore()
    const dates: Record<string, string> = {
      ahead: '2026-12-31T09:30:00.000Z',
      reminded: '2026-12-05T08:00:00.000Z',
      confirmed: '2026-11-20T10:00:00.000Z',
      phoned: '2026-11-25T11:15:00.000Z',
    }
    store.addAccount({ id: 'ahead', confirmBy: new Date(dates.ahead) })
    store.addAccount({ id: 'reminded', confirmBy: new Date(dates.reminded) })
    store.addAccount({ id: 'confirmed', emailConfirmedAt: daysFromNow(-20), confirmBy: new Date(dates.confirmed) })
    store.addAccount({ id: 'phoned', phone: '+15559990046', confirmBy: new Date(dates.phoned) })
    store.addAccount({ id: 'due', confirmBy: daysFromNow(-1), reminderSentAt: REMINDED })
    const { purge, reminded } = harness(store)

    await purge.runCycle()
    await purge.runCycle()

    assert.deepEqual(reminded, ['reminded'], 'the cycle did real work around them')
    assert.equal(store.account('due'), undefined)
    for (const [id, date] of Object.entries(dates)) {
      assert.equal(store.account(id)?.confirmBy?.toISOString(), date, `${id} keeps its date`)
    }
  })

  describe('lease', () => {
    it('does no work without it', async () => {
      const store = createMemoryPurgeStore()
      store.addAccount({ id: 'due', confirmBy: daysFromNow(-1), reminderSentAt: REMINDED })
      store.addTree({ id: 't1', ownerId: 'due' })
      store.addAccount({ id: 'soon', confirmBy: daysFromNow(3) })
      const { purge, lines, reminded } = harness(store, { lease: deniedLease })

      await purge.runCycle()

      assert.ok(store.account('due'), 'left for whoever holds the lease')
      assert.ok(store.tree('t1'))
      assert.deepEqual(reminded, [], 'no reminder goes out')
      assert.equal(store.account('soon')?.reminderSentAt, null)
      assert.deepEqual(lines, [])
    })

    it('still purges when it fails open, which is what an unreachable Redis becomes', async () => {
      const store = createMemoryPurgeStore()
      store.addAccount({ id: 'due', confirmBy: daysFromNow(-1), reminderSentAt: REMINDED })
      store.addTree({ id: 't1', ownerId: 'due' })

      await harness(store, { lease: failOpenLease }).purge.runCycle()

      assert.equal(store.account('due'), undefined)
      assert.equal(store.tree('t1'), undefined)
    })

    it('fails open safely: two instances running at once delete an account once', async () => {
      const store = createMemoryPurgeStore()
      store.addAccount({ id: 'due', confirmBy: daysFromNow(-1), reminderSentAt: REMINDED })
      store.addTree({ id: 't1', ownerId: 'due', people: 2 })
      const first = harness(store, { lease: failOpenLease })
      const second = harness(store, { lease: failOpenLease })

      await Promise.all([first.purge.runCycle(), second.purge.runCycle()])

      assert.equal(store.account('due'), undefined)
      assert.deepEqual(
        [...first.lines, ...second.lines],
        ['[purge] deleted account due: trees t1(2)'],
        'reported once, by whichever instance took the lock first',
      )
      assert.deepEqual([...first.closed, ...second.closed], [['t1']], 'its room is closed once')
    })
  })

  describe('pruning refresh tokens', () => {
    for (const mode of ['on', 'dry-run', 'off'] as const) {
      it(`runs once a cycle in ${mode} mode, at the cycle's clock`, async () => {
        const store = createMemoryPurgeStore()
        await harness(store, { mode }).purge.runCycle()
        assert.deepEqual(store.prunes, [NOW])
      })
    }

    it('waits for the lease, like the rest of the cycle', async () => {
      const store = createMemoryPurgeStore()
      await harness(store, { lease: deniedLease }).purge.runCycle()
      assert.deepEqual(store.prunes, [])
    })

    it('logs how many tokens went, and nothing when none did', async () => {
      const store = createMemoryPurgeStore()
      store.pruneOutcome = 3
      const some = harness(store)
      await some.purge.runCycle()
      assert.deepEqual(some.lines, ['[purge] pruned 3 refresh tokens'])

      store.pruneOutcome = 0
      const none = harness(store)
      await none.purge.runCycle()
      assert.deepEqual(none.lines, [])
    })

    it('a failure is logged and the accounts are purged anyway', async () => {
      const store = createMemoryPurgeStore()
      store.addAccount({ id: 'due', confirmBy: daysFromNow(-1), reminderSentAt: REMINDED })
      store.pruneOutcome = { throws: 'deadlock' }
      const { purge, lines } = harness(store)

      await purge.runCycle()

      assert.equal(store.account('due'), undefined)
      assert.deepEqual(lines, ['[purge] pruning refresh tokens failed: Error: deadlock', '[purge] deleted account due: no trees'])
    })
  })

  describe('modes', () => {
    it('off purges and reminds nobody', async () => {
      const store = createMemoryPurgeStore()
      store.addAccount({ id: 'due', confirmBy: daysFromNow(-1), reminderSentAt: REMINDED })
      store.addTree({ id: 't1', ownerId: 'due' })
      store.addAccount({ id: 'soon', confirmBy: daysFromNow(3) })
      const { purge, lines, reminded, closed } = harness(store, { mode: 'off' })

      await purge.runCycle()

      assert.ok(store.account('due'))
      assert.ok(store.tree('t1'))
      assert.deepEqual(reminded, [])
      assert.equal(store.account('soon')?.reminderSentAt, null)
      assert.deepEqual(closed, [])
      assert.deepEqual(lines, [])
    })

    it('dry-run deletes nothing, sends nothing, and reports exactly what on would delete', async () => {
      const seed = () => {
        const store = createMemoryPurgeStore()
        store.addAccount({ id: 'a1', confirmBy: daysFromNow(-1), reminderSentAt: REMINDED })
        store.addTree({ id: 't1', ownerId: 'a1', people: 3 })
        store.addTree({ id: 't2', ownerId: 'a1', people: 0 })
        store.addAccount({ id: 'owner', phone: '+15559990044' })
        store.addAccount({ id: 'joiner', confirmBy: daysFromNow(-3), reminderSentAt: REMINDED })
        store.addTree({ id: 'family', ownerId: 'owner', people: 9, members: ['owner', 'joiner'] })
        store.addAccount({ id: 'confirmed', emailConfirmedAt: daysFromNow(-9), confirmBy: daysFromNow(-1), reminderSentAt: REMINDED })
        store.addAccount({ id: 'soon', confirmBy: daysFromNow(4) })
        return store
      }
      const dryStore = seed()
      const dry = harness(dryStore, { mode: 'dry-run' })
      const onStore = seed()
      const on = harness(onStore, { mode: 'on' })

      await dry.purge.runCycle()
      await on.purge.runCycle()

      assert.deepEqual(on.lines, [
        '[purge] deleted account a1: trees t1(3), t2(0)',
        '[purge] deleted account joiner: no trees',
      ])
      assert.deepEqual(dry.lines, [
        '[purge] dry-run: would delete account a1: trees t1(3), t2(0)',
        '[purge] dry-run: would delete account joiner: no trees',
        '[purge] dry-run cycle: would delete 2 accounts and send 1 reminder',
      ])
      for (const id of ['a1', 'owner', 'joiner', 'confirmed', 'soon']) {
        assert.ok(dryStore.account(id), `dry-run kept account ${id}`)
      }
      for (const id of ['t1', 't2']) assert.ok(dryStore.tree(id), `dry-run kept tree ${id}`)
      assert.deepEqual(dryStore.tree('family')?.members, ['owner', 'joiner'], 'and the membership')
      assert.deepEqual(dry.reminded, [], 'dry-run sends no reminder')
      assert.equal(dryStore.account('soon')?.reminderSentAt, null, 'and records none')
      assert.deepEqual(dry.closed, [], 'dry-run closes no room')
    })

    it('dry-run reports a late reminder and moves no date', async () => {
      const store = createMemoryPurgeStore()
      store.addAccount({ id: 'overdue', confirmBy: daysFromNow(-1) })
      const { purge, lines, reminded } = harness(store, { mode: 'dry-run' })

      await purge.runCycle()

      const moved = confirmByFrom(NOW, 7).toISOString()
      assert.deepEqual(lines, [
        `[purge] dry-run: would remind account overdue late and move its date to ${moved}`,
        '[purge] dry-run cycle: would delete 0 accounts and send 1 reminder',
      ])
      assert.equal(store.account('overdue')?.confirmBy?.toISOString(), daysFromNow(-1).toISOString())
      assert.deepEqual(reminded, [])
    })

    it('dry-run says it ran even when there is nothing to do', async () => {
      const store = createMemoryPurgeStore()
      store.addAccount({ id: 'owner', phone: '+15559990045' })
      const { purge, lines } = harness(store, { mode: 'dry-run' })

      await purge.runCycle()

      assert.deepEqual(lines, ['[purge] dry-run cycle: would delete 0 accounts and send 0 reminders'])
    })
  })

  describe('reminders', () => {
    it('go once to an unconfirmed account within 7 days of its date, and are recorded', async () => {
      const store = createMemoryPurgeStore()
      store.addAccount({ id: 'soon', phone: null, emailConfirmedAt: null, confirmBy: daysFromNow(6) })
      const { purge, reminded } = harness(store)

      await purge.runCycle()

      assert.deepEqual(reminded, ['soon'])
      assert.deepEqual(store.account('soon')?.reminderSentAt, NOW)
    })

    it('do not go to an account further out than 7 days', async () => {
      const store = createMemoryPurgeStore()
      store.addAccount({ id: 'later', phone: null, emailConfirmedAt: null, confirmBy: daysFromNow(8) })
      const { purge, reminded } = harness(store)

      await purge.runCycle()

      assert.deepEqual(reminded, [])
      assert.equal(store.account('later')?.reminderSentAt, null)
    })

    it('go late to an account whose date passed unreminded, moving its date a week out first', async () => {
      const store = createMemoryPurgeStore()
      // Email was failing until now: no reminder was ever recorded.
      store.addAccount({ id: 'overdue', confirmBy: daysFromNow(-1) })
      const named: Array<string | undefined> = []
      const { purge, lines } = harness(store, {
        sendReminder: async (account) => void named.push(account.confirmBy?.toISOString()),
      })

      await purge.runCycle()

      const moved = confirmByFrom(NOW, 7)
      assert.ok(store.account('overdue'), 'never purged without a reminder')
      assert.equal(store.account('overdue')?.confirmBy?.toISOString(), moved.toISOString())
      assert.deepEqual(named, [moved.toISOString()], 'the reminder names the moved date')
      assert.deepEqual(store.account('overdue')?.reminderSentAt, NOW)
      assert.deepEqual(lines, [`[purge] account overdue was reminded late; its date moves to ${moved.toISOString()}`])
    })

    it('move a date under 3 days away, and keep one further out', async () => {
      const store = createMemoryPurgeStore()
      store.addAccount({ id: 'close', confirmBy: daysFromNow(2) })
      store.addAccount({ id: 'enough', confirmBy: daysFromNow(5) })
      const { purge, reminded } = harness(store)

      await purge.runCycle()

      assert.deepEqual(reminded, ['close', 'enough'])
      assert.equal(store.account('close')?.confirmBy?.toISOString(), confirmByFrom(NOW, 7).toISOString())
      assert.equal(store.account('enough')?.confirmBy?.toISOString(), daysFromNow(5).toISOString())
    })

    it('after a late one fails to send, go again naming the moved date and move nothing more', async () => {
      const store = createMemoryPurgeStore()
      store.addAccount({ id: 'overdue', confirmBy: daysFromNow(-1) })
      let fail = true
      const named: Array<string | undefined> = []
      const first = harness(store, {
        sendReminder: async (account) => {
          named.push(account.confirmBy?.toISOString())
          if (fail) throw new Error('smtp unavailable')
        },
      })

      await first.purge.runCycle()
      fail = false
      const moved = confirmByFrom(NOW, 7).toISOString()
      assert.equal(store.account('overdue')?.reminderSentAt, null, 'not recorded')
      assert.equal(store.account('overdue')?.confirmBy?.toISOString(), moved, 'the date stays moved')

      const second = harness(store, {
        // A whole day a week out can be up to 8.5 days away, past the reminder
        // window, so the retry goes once the date is inside it.
        clock: () => daysFromNow(2),
        sendReminder: async (account) => void named.push(account.confirmBy?.toISOString()),
      })
      await second.purge.runCycle()

      assert.deepEqual(named, [moved, moved])
      assert.equal(store.account('overdue')?.confirmBy?.toISOString(), moved)
      assert.deepEqual(second.lines, [], 'no second move')
    })

    it('neither move nor send for an account confirmed between being selected and being moved', async () => {
      const store = createMemoryPurgeStore()
      store.addAccount({ id: 'overdue', confirmBy: daysFromNow(-1) })
      const slow: PurgeStore = {
        ...store,
        moveConfirmBy: async (id, from, to) => {
          store.update(id, { emailConfirmedAt: NOW, confirmBy: null })
          return store.moveConfirmBy(id, from, to)
        },
      }
      const { purge, reminded } = harness(store, { store: slow })

      await purge.runCycle()

      assert.deepEqual(reminded, [])
      assert.equal(store.account('overdue')?.confirmBy, null, 'a confirmed account gets no date back')
    })

    it('never go to an account with a confirmed email', async () => {
      const store = createMemoryPurgeStore()
      store.addAccount({
        id: 'confirmed',
        phone: null,
        emailConfirmedAt: daysFromNow(-10),
        confirmBy: daysFromNow(3),
      })
      const { purge, reminded } = harness(store)

      await purge.runCycle()

      assert.deepEqual(reminded, [])
    })

    it('never go to an account with a phone, which counts as confirmed', async () => {
      const store = createMemoryPurgeStore()
      store.addAccount({
        id: 'phoned',
        phone: '+15559990043',
        emailConfirmedAt: null,
        confirmBy: daysFromNow(3),
      })
      const { purge, reminded } = harness(store)

      await purge.runCycle()

      assert.deepEqual(reminded, [])
    })

    it('are not repeated by a second cycle', async () => {
      const store = createMemoryPurgeStore()
      store.addAccount({ id: 'soon', confirmBy: daysFromNow(6) })
      const { purge, reminded } = harness(store)

      await purge.runCycle()
      await purge.runCycle()

      assert.deepEqual(reminded, ['soon'])
    })

    it('are recorded only once the send resolves, so a failed send goes again next cycle', async () => {
      const store = createMemoryPurgeStore()
      store.addAccount({ id: 'bounced', confirmBy: daysFromNow(4) })
      store.addAccount({ id: 'fine', confirmBy: daysFromNow(3) })
      const attempts: string[] = []
      let failNext = true
      const { purge, lines } = harness(store, {
        sendReminder: async (account) => {
          attempts.push(account.id)
          if (account.id === 'bounced' && failNext) {
            failNext = false
            throw new Error('smtp unavailable')
          }
        },
      })

      await purge.runCycle()

      assert.equal(store.account('bounced')?.reminderSentAt, null, 'not recorded')
      assert.deepEqual(store.account('fine')?.reminderSentAt, NOW, 'the others still go')
      assert.deepEqual(lines, ['[purge] reminder to account bounced failed: Error: smtp unavailable'])

      await purge.runCycle()

      assert.deepEqual(attempts, ['bounced', 'fine', 'bounced'])
      assert.deepEqual(store.account('bounced')?.reminderSentAt, NOW)
    })
  })
})

describe('startPurge', () => {
  const INTERVAL = 60_000
  /** Lets the cycle a tick started run to its end: every store call here is promise work. */
  const settle = () => new Promise((resolve) => setImmediate(resolve))

  function loopOptions(store: PurgeStore, lease: DrainLease = failOpenLease) {
    const lines: string[] = []
    const opts = {
      store,
      lease,
      mode: 'on' as const,
      clock: () => NOW,
      sendReminder: async () => {},
      onTreesDeleted: async () => {},
      log: (line: string) => lines.push(line),
      intervalMs: INTERVAL,
    }
    return { opts, lines }
  }

  // Timers are mocked in both, so a loop that fails to stop fails its test instead of
  // keeping the run alive forever.

  it('runs a cycle each interval until stopped, then lets the lease go', async (t) => {
    t.mock.timers.enable({ apis: ['setTimeout'] })
    const store = createMemoryPurgeStore()
    store.addAccount({ id: 'first', confirmBy: daysFromNow(-1), reminderSentAt: REMINDED })
    let released = false
    const lease: DrainLease = { acquire: async () => true, release: async () => void (released = true) }
    const { opts, lines } = loopOptions(store, lease)

    const stop = startPurge(opts)
    await settle()
    assert.deepEqual(lines, ['[purge] started in on mode'])
    assert.ok(store.account('first'), 'the first cycle waits one interval, as the WAL drain does')

    t.mock.timers.tick(INTERVAL)
    await settle()
    assert.equal(store.account('first'), undefined, 'purged by the first cycle')

    store.addAccount({ id: 'second', confirmBy: daysFromNow(-1), reminderSentAt: REMINDED })
    t.mock.timers.tick(INTERVAL)
    await settle()
    assert.equal(store.account('second'), undefined, 'and the next')

    await stop()
    assert.equal(released, true, 'the lease is let go')
    store.addAccount({ id: 'after', confirmBy: daysFromNow(-1), reminderSentAt: REMINDED })
    t.mock.timers.tick(INTERVAL * 5)
    await settle()
    assert.ok(store.account('after'), 'no cycle runs once stopped')
  })

  it('stopped mid-cycle, lets that cycle finish and starts no other', async (t) => {
    t.mock.timers.enable({ apis: ['setTimeout'] })
    const store = createMemoryPurgeStore()
    store.addAccount({ id: 'due', confirmBy: daysFromNow(-1), reminderSentAt: REMINDED })
    let open: () => void = () => {}
    const gate = new Promise<void>((resolve) => (open = resolve))
    const slow: PurgeStore = {
      ...store,
      candidates: async (now) => {
        await gate
        return store.candidates(now)
      },
    }
    const { opts } = loopOptions(slow)

    const stop = startPurge(opts)
    t.mock.timers.tick(INTERVAL)
    const stopping = stop()
    open()
    await stopping

    assert.equal(store.account('due'), undefined, 'the cycle in flight finished')
    store.addAccount({ id: 'after', confirmBy: daysFromNow(-1), reminderSentAt: REMINDED })
    t.mock.timers.tick(INTERVAL * 5)
    await settle()
    assert.ok(store.account('after'), 'and no other started')
  })

  it('logs a cycle that throws and runs the next one anyway', async (t) => {
    t.mock.timers.enable({ apis: ['setTimeout'] })
    const store = createMemoryPurgeStore()
    store.addAccount({ id: 'due', confirmBy: daysFromNow(-1), reminderSentAt: REMINDED })
    let down = true
    const flaky: PurgeStore = {
      ...store,
      candidates: async (now) => {
        if (down) {
          down = false
          throw new Error('database unreachable')
        }
        return store.candidates(now)
      },
    }
    const { opts, lines } = loopOptions(flaky)

    const stop = startPurge(opts)
    t.mock.timers.tick(INTERVAL)
    await settle()
    assert.ok(lines.includes('[purge] cycle error: Error: database unreachable'))
    assert.ok(store.account('due'))

    t.mock.timers.tick(INTERVAL)
    await settle()
    assert.equal(store.account('due'), undefined, 'the next cycle purges')
    await stop()
  })
})

// PURGE_MODE. A throw here is the server refusing to start.
describe('parsePurgeMode', () => {
  it('is on when unset', () => {
    assert.equal(parsePurgeMode(undefined), 'on')
  })

  it('takes each mode by name, with spaces around it allowed', () => {
    assert.equal(parsePurgeMode('on'), 'on')
    assert.equal(parsePurgeMode('dry-run'), 'dry-run')
    assert.equal(parsePurgeMode(' off '), 'off')
  })

  it('refuses anything else, set but empty included, rather than falling back to on', () => {
    for (const raw of ['', ' ', 'dryrun', 'ON', 'true', 'false', 'dry-run,off']) {
      assert.throws(() => parsePurgeMode(raw), /PURGE_MODE/, JSON.stringify(raw))
    }
  })
})
