import type { Prisma } from '../generated/prisma/client.js'
import { prisma } from '../prisma.js'
import { lockAccount } from '../lib/accountLock.js'
import { issueEmailLink } from '../lib/emailLinks.js'
import { confirmLink } from '../mail/links.js'
import { logSendFailure, type Mailer } from '../mail/mailer.js'
import { reminderMessage } from '../mail/messages.js'
import type { PurgeAccount, PurgedTree, PurgeStore } from './purge.js'

/**
 * The production adapter at the purge's store seam, and the only code that
 * touches the tables for it. Tests of the rule supply their own store.
 */

/** The columns the rule reads, and nothing else about an account. */
const RULE_COLUMNS = {
  id: true,
  phone: true,
  emailConfirmedAt: true,
  confirmBy: true,
  reminderSentAt: true,
} satisfies Prisma.UserSelect

/**
 * Long enough to delete a big tree. Its people, edges and event log go with it
 * by cascade, inside the transaction; one that timed out would roll back and
 * time out again every cycle.
 */
const PURGE_TIMEOUT_MS = 60_000

/** An account row cut down to the rule's columns. */
function pick(account: PurgeAccount): PurgeAccount {
  const { id, phone, emailConfirmedAt, confirmBy, reminderSentAt } = account
  return { id, phone, emailConfirmedAt, confirmBy, reminderSentAt }
}

async function ownedTrees(db: Prisma.TransactionClient, accountId: string): Promise<PurgedTree[]> {
  const trees = await db.familyTree.findMany({
    where: { ownerId: accountId },
    select: { id: true, _count: { select: { persons: true } } },
    orderBy: { createdAt: 'asc' },
  })
  return trees.map((tree) => ({ id: tree.id, people: tree._count.persons }))
}

export const prismaPurgeStore: PurgeStore = {
  async candidates(now) {
    // All four conditions, in SQL as well as in the core, so the confirmBy
    // index narrows the scan and a stray date on a confirmed account, one with
    // a phone or one never reminded never even comes back.
    return prisma.user.findMany({
      where: { confirmBy: { lte: now }, phone: null, emailConfirmedAt: null, reminderSentAt: { not: null } },
      select: RULE_COLUMNS,
      orderBy: { confirmBy: 'asc' },
    })
  },

  ownedTrees: (accountId) => ownedTrees(prisma, accountId),

  async purgeUnderLock(accountId, recheck) {
    return prisma.$transaction(
      async (tx) => {
        // The lock confirming an email takes, so the two cannot interleave:
        // a confirmation that got there first is what the re-read sees.
        const account = await lockAccount(tx, accountId)
        if (!account || !recheck(pick(account))) return null
        const trees = await ownedTrees(tx, accountId)
        // Trees first: FamilyTree.ownerId is ON DELETE RESTRICT. Memberships,
        // refresh tokens and email links go with the account by cascade.
        await tx.familyTree.deleteMany({ where: { ownerId: accountId } })
        await tx.user.delete({ where: { id: accountId } })
        return trees
      },
      { timeout: PURGE_TIMEOUT_MS },
    )
  },

  async reminderCandidates(until) {
    return prisma.user.findMany({
      where: { confirmBy: { lte: until }, phone: null, emailConfirmedAt: null, reminderSentAt: null },
      select: RULE_COLUMNS,
    })
  },

  async markReminded(accountId, at) {
    // updateMany: an account deleted since its reminder went is not an error.
    await prisma.user.updateMany({ where: { id: accountId }, data: { reminderSentAt: at } })
  },

  async moveConfirmBy(accountId, from, to) {
    // One conditional write: confirming sets confirmBy to null in the same row,
    // and a non-null confirmBy is what the app reads as "unconfirmed", so an
    // account confirmed since it was selected must not match.
    const moved = await prisma.user.updateMany({
      where: { id: accountId, confirmBy: from, phone: null, emailConfirmedAt: null },
      data: { confirmBy: to },
    })
    return moved.count === 1
  },

  async pruneSessions(now) {
    // Judged as of `now`, not the database's clock, so a row revoked or created
    // after it counts as live: a cycle run with an old clock reaches only rows
    // that had already ended by then.
    return prisma.$executeRaw`
      DELETE FROM "RefreshToken" AS t
      WHERE NOT EXISTS (
        SELECT 1 FROM "RefreshToken" AS live
        WHERE live."sessionId" = t."sessionId"
          AND live."expiresAt" > ${now}
          AND (live."revokedAt" IS NULL OR live."revokedAt" > ${now})
      )`
  },
}

/**
 * The purge's sendReminder. The core hands it the rule's columns only, so the
 * address and the number of trees at stake are read here, by id. It issues a
 * fresh confirmation link, which voids the earlier ones, and resolves once the
 * mailer has taken the email, so the core records the reminder only after that.
 */
export function createReminderSender(opts: { mailer: Mailer; clientOrigin: string }) {
  return async (account: PurgeAccount): Promise<void> => {
    const row = await prisma.user.findUnique({
      where: { id: account.id },
      select: { email: true, confirmBy: true, _count: { select: { ownedTrees: true } } },
    })
    // Gone, or confirmed since it was selected: nothing is at stake any more.
    if (!row?.email || !row.confirmBy) return
    const token = await issueEmailLink({ userId: account.id, purpose: 'CONFIRM_EMAIL', address: row.email })
    const content = reminderMessage({
      link: confirmLink(opts.clientOrigin, token),
      confirmBy: row.confirmBy,
      treeCount: row._count.ownedTrees,
    })
    try {
      await opts.mailer.send({ to: row.email, ...content })
    } catch (err) {
      logSendFailure(account.id, err)
      // The core logs what this throws, and a provider's refusal can quote the
      // address back, so it gets no part of the original error.
      throw new Error('the reminder was not sent')
    }
  }
}
