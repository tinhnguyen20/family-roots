import { randomBytes } from 'node:crypto'
import type { EmailLinkPurpose, Prisma, User } from '../generated/prisma/client.js'
import { prisma } from '../prisma.js'
import { hashToken } from './jwt.js'
import { lockAccount } from './accountLock.js'

/**
 * The single-use links sent by email: confirming an address, and resetting a
 * password. Modelled on lib/wsTickets.ts.
 *
 * Only the token's hash is stored, with the address the link went to. A link
 * proves only that address: once the account's email has been corrected, a
 * link sent to the old one confirms nothing and resets nothing.
 */

const DAY = 24 * 60 * 60 * 1000

export const LINK_TTL_MS: Record<EmailLinkPurpose, number> = {
  CONFIRM_EMAIL: 7 * DAY,
  RESET_PASSWORD: 60 * 60 * 1000,
}

/**
 * Makes a link of `purpose` for the account at `address` and returns its raw
 * token, which goes into the email and nowhere else. Every earlier unused link
 * of that purpose for that account stops working.
 *
 * Pass `tx` to make it part of a larger transaction (the account it is for,
 * the lock it was decided under); without one it runs in its own.
 */
export async function issueEmailLink(
  link: { userId: string; purpose: EmailLinkPurpose; address: string },
  tx?: Prisma.TransactionClient,
): Promise<string> {
  const raw = randomBytes(32).toString('base64url')
  const now = new Date()
  const writes = (db: Prisma.TransactionClient) => [
    // Expired links would otherwise collect for as long as the account lives.
    db.emailLink.deleteMany({ where: { userId: link.userId, expiresAt: { lt: now } } }),
    db.emailLink.updateMany({
      where: { userId: link.userId, purpose: link.purpose, usedAt: null },
      data: { usedAt: now },
    }),
    db.emailLink.create({
      data: {
        ...link,
        tokenHash: hashToken(raw),
        expiresAt: new Date(now.getTime() + LINK_TTL_MS[link.purpose]),
        createdAt: now,
      },
    }),
  ]
  if (tx) {
    for (const write of writes(tx)) await write
  } else {
    await prisma.$transaction(writes(prisma))
  }
  return raw
}

/**
 * Spends a link of `purpose` and, in the same transaction, does what it is for.
 * Null for anything that cannot be used: unknown, of the other purpose,
 * already used (or voided by a newer one), expired, or sent to an address the
 * account no longer has. Nothing is written then.
 *
 * Takes the account's row lock (lib/accountLock.ts) before deciding, the lock
 * the purge takes, so a confirmation and a purge cannot interleave. `apply`
 * gets the account as it stands under that lock.
 */
export async function consumeEmailLink<T>(
  raw: string,
  purpose: EmailLinkPurpose,
  apply: (tx: Prisma.TransactionClient, account: User) => Promise<T>,
): Promise<T | null> {
  return prisma.$transaction(async (tx) => {
    const link = await tx.emailLink.findUnique({ where: { tokenHash: hashToken(raw) } })
    if (!link || link.purpose !== purpose) return null
    const account = await lockAccount(tx, link.userId)
    if (!account || account.email !== link.address) return null
    const now = new Date()
    // The condition is the claim: of two uses racing, one marks it and the other matches nothing.
    const spent = await tx.emailLink.updateMany({
      where: { id: link.id, usedAt: null, expiresAt: { gt: now } },
      data: { usedAt: now },
    })
    if (spent.count === 0) return null
    return apply(tx, account)
  })
}

/**
 * The address a link of `purpose` went to, if it could be spent now; null if
 * consumeEmailLink would refuse it. Spends nothing and takes no lock, so it is
 * a forecast and consumeEmailLink still decides. A reset uses it to check the
 * new password against that address, which while the link is good is the
 * account's own, before hashing anything.
 */
export async function usableLinkAddress(raw: string, purpose: EmailLinkPurpose): Promise<string | null> {
  const link = await prisma.emailLink.findUnique({
    where: { tokenHash: hashToken(raw) },
    include: { user: { select: { email: true } } },
  })
  if (!link || link.purpose !== purpose || link.usedAt || link.expiresAt <= new Date()) return null
  return link.user.email === link.address ? link.address : null
}

/** When the newest link of `purpose` was made for the account, for the one-a-minute limit on asking again. */
export async function lastLinkAt(
  tx: Prisma.TransactionClient,
  userId: string,
  purpose: EmailLinkPurpose,
): Promise<Date | null> {
  const last = await tx.emailLink.findFirst({
    where: { userId, purpose },
    orderBy: { createdAt: 'desc' },
    select: { createdAt: true },
  })
  return last?.createdAt ?? null
}
