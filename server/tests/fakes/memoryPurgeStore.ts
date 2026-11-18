import type { PurgeAccount, PurgedTree, PurgeStore } from '../../src/workers/purge.js'

export interface AccountSeed {
  id: string
  phone?: string | null
  emailConfirmedAt?: Date | null
  confirmBy?: Date | null
  reminderSentAt?: Date | null
}

export interface TreeSeed {
  id: string
  ownerId: string
  people?: number
  /** Accounts that joined the tree without owning it. */
  members?: string[]
}

export interface TreeRow {
  id: string
  ownerId: string
  people: number
  members: string[]
}

export interface MemoryPurgeStore extends PurgeStore {
  addAccount(seed: AccountSeed): void
  addTree(seed: TreeSeed): void
  account(id: string): PurgeAccount | undefined
  tree(id: string): TreeRow | undefined
  /** Change an account's row, as another request would. */
  update(id: string, patch: Partial<Omit<PurgeAccount, 'id'>>): void
  /**
   * Run `fn` once, when the purge reaches `accountId` after selecting it and before it
   * takes the row lock. That gap is where a confirm can land.
   */
  beforeLock(accountId: string, fn: () => void): void
  /** Make the locked unit of work throw for one account, once, changing nothing. */
  failOn(accountId: string, message: string): void
  /** The `now` of every pruneSessions call, in order. */
  prunes: Date[]
  /** What pruneSessions resolves to, or the message it throws with. */
  pruneOutcome: number | { throws: string }
}

/**
 * The in-memory adapter at the purge's store seam. No Postgres.
 *
 * It deliberately pre-filters nothing: every account comes back as a candidate, so
 * the only thing between an account and deletion in these tests is the core's own
 * rule. The Prisma adapter narrows candidates in SQL; the core must not lean on that.
 */
export function createMemoryPurgeStore(): MemoryPurgeStore {
  const accounts = new Map<string, PurgeAccount>()
  const trees = new Map<string, TreeRow>()
  const lockHooks = new Map<string, () => void>()
  const throwOn = new Map<string, string>()

  const copy = (account: PurgeAccount): PurgeAccount => ({ ...account })

  const store: MemoryPurgeStore = {
    prunes: [],
    pruneOutcome: 0,

    // The rule is SQL in the Prisma adapter and is tested there; the core only
    // decides when it runs.
    async pruneSessions(now) {
      store.prunes.push(now)
      const outcome = store.pruneOutcome
      if (typeof outcome === 'number') return outcome
      throw new Error(outcome.throws)
    },

    addAccount(seed) {
      accounts.set(seed.id, {
        id: seed.id,
        phone: seed.phone ?? null,
        emailConfirmedAt: seed.emailConfirmedAt ?? null,
        confirmBy: seed.confirmBy ?? null,
        reminderSentAt: seed.reminderSentAt ?? null,
      })
    },

    addTree(seed) {
      trees.set(seed.id, {
        id: seed.id,
        ownerId: seed.ownerId,
        people: seed.people ?? 0,
        members: [...(seed.members ?? [])],
      })
    },

    account(id) {
      const account = accounts.get(id)
      return account && copy(account)
    },

    tree(id) {
      const tree = trees.get(id)
      return tree && { ...tree, members: [...tree.members] }
    },

    update(id, patch) {
      const account = accounts.get(id)
      if (!account) throw new Error(`no account ${id}`)
      Object.assign(account, patch)
    },

    beforeLock(accountId, fn) {
      lockHooks.set(accountId, fn)
    },

    failOn(accountId, message) {
      throwOn.set(accountId, message)
    },

    async candidates() {
      return [...accounts.values()].map(copy)
    },

    async ownedTrees(accountId) {
      return [...trees.values()]
        .filter((tree) => tree.ownerId === accountId)
        .map((tree): PurgedTree => ({ id: tree.id, people: tree.people }))
    },

    async purgeUnderLock(accountId, recheck) {
      const hook = lockHooks.get(accountId)
      lockHooks.delete(accountId)
      hook?.()

      const message = throwOn.get(accountId)
      if (message !== undefined) {
        throwOn.delete(accountId)
        throw new Error(message)
      }

      // Everything from here to the return is one transaction holding the row lock:
      // the re-read below is the row as it is now, not as it was when selected.
      const account = accounts.get(accountId)
      if (!account || !recheck(copy(account))) return null

      const owned: PurgedTree[] = []
      for (const tree of trees.values()) {
        if (tree.ownerId !== accountId) continue
        owned.push({ id: tree.id, people: tree.people })
        trees.delete(tree.id)
      }
      accounts.delete(accountId)
      // TreeMember cascades with the account; the trees it joined do not.
      for (const tree of trees.values()) {
        tree.members = tree.members.filter((member) => member !== accountId)
      }
      return owned
    },

    // Every account again, for the same reason as candidates().
    async reminderCandidates() {
      return [...accounts.values()].map(copy)
    },

    async markReminded(accountId, at) {
      const account = accounts.get(accountId)
      if (account) account.reminderSentAt = at
    },

    async moveConfirmBy(accountId, from, to) {
      const account = accounts.get(accountId)
      if (
        !account ||
        account.phone !== null ||
        account.emailConfirmedAt !== null ||
        account.confirmBy?.getTime() !== from.getTime()
      ) {
        return false
      }
      account.confirmBy = to
      return true
    },
  }
  return store
}
