/**
 * The purge: deletes accounts that signed up with an email, never confirmed it and
 * never added a phone, once their confirm-by date has passed, with every tree they own,
 * and only once a reminder naming that date has gone out.
 *
 * Only decisions live here. Like the WAL drain, everything it touches sits behind a
 * seam, so the rule can be pinned without a database:
 *
 *   store  — where accounts come from and what deleting one means. The Prisma adapter
 *            is the only code that touches the tables.
 *   lease  — who may purge right now. It may fail open: the row lock in the store's
 *            unit of work makes a double run harmless.
 *   clock  — what "now" is. The grace setting is never read here, so changing it
 *            cannot move a date anybody was already shown. The one date the purge
 *            writes is a late reminder's (see reminderDate), always later, and named
 *            in the email that goes with it.
 */

import { confirmByFrom } from '../lib/confirmByDay.js'
import type { DrainLease } from './walDrain.js'

/** The columns the rule reads. Nothing else about an account reaches the core. */
export interface PurgeAccount {
  id: string
  phone: string | null
  emailConfirmedAt: Date | null
  confirmBy: Date | null
  reminderSentAt: Date | null
}

export interface PurgedTree {
  id: string
  /** People in the tree when it was deleted. */
  people: number
}

export interface PurgeStore {
  /**
   * Accounts the purge might take at `now`. The adapter's SQL may pre-filter on the
   * rule, but the core re-applies isPurgeable to every row it gets.
   */
  candidates(now: Date): Promise<PurgeAccount[]>
  /** The trees an account owns, with their people. Read-only: what dry-run reports. */
  ownedTrees(accountId: string): Promise<PurgedTree[]>
  /**
   * One transaction under the account's row lock: re-read the account and pass it to
   * `recheck`. Only if that returns true, delete every tree the account owns and then
   * the account. Resolves to the deleted trees, or null when the account was spared or
   * is already gone.
   */
  purgeUnderLock(
    accountId: string,
    recheck: (account: PurgeAccount) => boolean,
  ): Promise<PurgedTree[] | null>
  /**
   * Accounts that might be due their reminder: confirm-by date at or before `until`.
   * May pre-filter on the rest of the rule too; the core re-applies isDueReminder.
   */
  reminderCandidates(until: Date): Promise<PurgeAccount[]>
  /** Record that the account's one reminder was handed off at `at`. */
  markReminded(accountId: string, at: Date): Promise<void>
  /**
   * Move an unconfirmed account's date from `from` to `to`, only if it still has no
   * phone, no confirmed email and the date `from`. Resolves to whether it moved: a
   * confirmed account must never get a date back.
   */
  moveConfirmBy(accountId: string, from: Date, to: Date): Promise<boolean>
  /**
   * Delete the refresh tokens of every session with nothing live in it at `now`:
   * no token unexpired and unrevoked as of then. Revoked tokens of a session that
   * goes on are kept until it ends, since they are what reuse detection looks up.
   * Resolves to how many rows went.
   */
  pruneSessions(now: Date): Promise<number>
}

/**
 * `on` deletes and reminds. `dry-run` logs what `on` would delete and does nothing
 * else, which is how it is watched in production before it is trusted. `off` stops it.
 * Whatever the mode, each cycle also prunes ended sessions' refresh tokens.
 */
export type PurgeMode = 'on' | 'dry-run' | 'off'

const MODES: readonly PurgeMode[] = ['on', 'dry-run', 'off']

/**
 * A deleting worker's mode setting, named `name` in the environment. Unset is `on`.
 * Anything that is not a mode, set but empty included, is refused rather than read
 * as `on`: a typo meant to switch off a job that deletes must stop the server, not
 * let it run. The retention worker reads its RETENTION_MODE through this too.
 */
export function parseWorkerMode(name: string, raw: string | undefined): PurgeMode {
  if (raw === undefined) return 'on'
  const mode = raw.trim()
  if (!MODES.includes(mode as PurgeMode)) {
    throw new Error(`${name} must be on, dry-run or off, got: "${raw}"`)
  }
  return mode as PurgeMode
}

/** The PURGE_MODE setting. See parseWorkerMode. */
export function parsePurgeMode(raw: string | undefined): PurgeMode {
  return parseWorkerMode('PURGE_MODE', raw)
}

export interface PurgeOptions {
  store: PurgeStore
  lease: DrainLease
  mode: PurgeMode
  clock: () => Date
  /** Issues a fresh link and hands the reminder email off. Resolves once it is handed off. */
  sendReminder(account: PurgeAccount): Promise<void>
  /** Called after the delete commits, with the trees it took. Closes their live rooms. */
  onTreesDeleted(treeIds: string[]): Promise<void>
  log(line: string): void
}

export interface Purge {
  /** One pass. Exposed so tests can step the loop instead of waiting on it. */
  runCycle(): Promise<void>
}

/**
 * The rule. All four must hold; a confirm-by date alone is never enough, so a bug
 * that leaves one behind on a confirmed account deletes nothing. The reminder is
 * what keeps broken email from deleting anyone: while no email can be sent, no
 * reminder is recorded, and nobody is purged.
 */
export function isPurgeable(account: PurgeAccount, now: Date): boolean {
  return (
    account.confirmBy !== null &&
    account.confirmBy.getTime() <= now.getTime() &&
    account.phone === null &&
    account.emailConfirmedAt === null &&
    account.reminderSentAt !== null
  )
}

const DAY_MS = 24 * 60 * 60 * 1000

/** How long before its date an account is sent its one reminder. */
export const REMINDER_LEAD_MS = 7 * DAY_MS

/** The least notice a reminder gives. One that would give less moves the date. */
export const MIN_NOTICE_MS = 3 * DAY_MS

/**
 * Unconfirmed and no phone, as for the purge, no reminder yet, and a date inside the
 * window or already passed: one that passed while email was failing is still owed
 * its reminder, and reminderDate moves it before any email names it.
 */
export function isDueReminder(account: PurgeAccount, now: Date): boolean {
  return (
    account.confirmBy !== null &&
    account.confirmBy.getTime() <= now.getTime() + REMINDER_LEAD_MS &&
    account.phone === null &&
    account.emailConfirmedAt === null &&
    account.reminderSentAt === null
  )
}

/**
 * The date a reminder sent at `now` names. Its own, when that is at least
 * MIN_NOTICE_MS away. Otherwise the reminder is late (email was failing, or came
 * back only just in time) and the date moves to a week from now, a whole day as
 * sign-up's are, so nobody is purged on less than a week's notice of the date
 * that applies.
 */
export function reminderDate(account: PurgeAccount & { confirmBy: Date }, now: Date): Date {
  if (account.confirmBy.getTime() - now.getTime() >= MIN_NOTICE_MS) return account.confirmBy
  return confirmByFrom(now, REMINDER_LEAD_MS / DAY_MS)
}

/** Ids and counts only: purge logs never carry an email address or a name. */
function describeTrees(trees: PurgedTree[]): string {
  if (trees.length === 0) return 'no trees'
  return `trees ${trees.map((tree) => `${tree.id}(${tree.people})`).join(', ')}`
}

const count = (n: number, noun: string) => `${n} ${noun}${n === 1 ? '' : 's'}`

export function createPurge(opts: PurgeOptions): Purge {
  const { store, clock, log } = opts

  const purgeable = async (now: Date) =>
    (await store.candidates(now)).filter((account) => isPurgeable(account, now))

  const dueReminders = async (now: Date) =>
    (await store.reminderCandidates(new Date(now.getTime() + REMINDER_LEAD_MS))).filter(
      (account) => isDueReminder(account, now),
    )

  /** Reads only: it never calls anything on the store that writes. */
  async function dryRun(now: Date): Promise<void> {
    const accounts = await purgeable(now)
    for (const account of accounts) {
      const trees = await store.ownedTrees(account.id)
      log(`[purge] dry-run: would delete account ${account.id}: ${describeTrees(trees)}`)
    }
    const reminders = await dueReminders(now)
    for (const account of reminders) {
      const date = reminderDate(account as PurgeAccount & { confirmBy: Date }, now)
      if (date !== account.confirmBy) {
        log(`[purge] dry-run: would remind account ${account.id} late and move its date to ${date.toISOString()}`)
      }
    }
    // Said every cycle, so a quiet dry-run can be told apart from one that is not running.
    log(
      `[purge] dry-run cycle: would delete ${count(accounts.length, 'account')}` +
        ` and send ${count(reminders.length, 'reminder')}`,
    )
  }

  /**
   * In every mode: the mode is about deleting accounts, and a pruned token is one
   * no request can use. A failure here holds up nothing else.
   */
  async function prune(now: Date): Promise<void> {
    try {
      const pruned = await store.pruneSessions(now)
      if (pruned > 0) log(`[purge] pruned ${count(pruned, 'refresh token')}`)
    } catch (err) {
      log(`[purge] pruning refresh tokens failed: ${String(err)}`)
    }
  }

  return {
    async runCycle() {
      if (!(await opts.lease.acquire())) return
      const now = clock()
      await prune(now)
      if (opts.mode === 'off') return
      if (opts.mode === 'dry-run') return dryRun(now)

      for (const account of await purgeable(now)) {
        try {
          const trees = await store.purgeUnderLock(account.id, (fresh) => isPurgeable(fresh, now))
          if (!trees) continue
          log(`[purge] deleted account ${account.id}: ${describeTrees(trees)}`)
          if (trees.length > 0) await opts.onTreesDeleted(trees.map((tree) => tree.id))
        } catch (err) {
          // One account that cannot be purged (a deadlock, say) does not hold up the
          // rest. Its transaction rolled back, so the next cycle tries it again.
          log(`[purge] failed to purge account ${account.id}: ${String(err)}`)
        }
      }

      for (const due of await dueReminders(now)) {
        let account = due
        try {
          // isDueReminder checked confirmBy is set.
          const date = reminderDate(due as PurgeAccount & { confirmBy: Date }, now)
          if (date !== due.confirmBy) {
            if (!(await store.moveConfirmBy(due.id, due.confirmBy!, date))) continue
            log(`[purge] account ${due.id} was reminded late; its date moves to ${date.toISOString()}`)
            account = { ...due, confirmBy: date }
          }
          await opts.sendReminder(account)
        } catch (err) {
          // Left unrecorded, so the next cycle tries it again. One bad send does not
          // hold up the rest.
          log(`[purge] reminder to account ${account.id} failed: ${String(err)}`)
          continue
        }
        // Only once the send is handed off.
        await store.markReminded(account.id, clock())
      }
    },
  }
}

/**
 * Runs the purge until the returned stop function is called. Cycles never overlap:
 * the next one is scheduled when the last has settled.
 */
export function startPurge(opts: PurgeOptions & { intervalMs: number }): () => Promise<void> {
  const purge = createPurge(opts)
  let timer: ReturnType<typeof setTimeout> | null = null
  let running: Promise<void> = Promise.resolve()
  let stopped = false

  const tick = () => {
    running = purge
      .runCycle()
      .catch((err) => opts.log(`[purge] cycle error: ${String(err)}`))
      .finally(() => {
        if (!stopped) timer = setTimeout(tick, opts.intervalMs)
      })
  }

  timer = setTimeout(tick, opts.intervalMs)
  opts.log(`[purge] started in ${opts.mode} mode`)

  return async () => {
    stopped = true
    if (timer) clearTimeout(timer)
    await running
    await opts.lease.release()
  }
}
