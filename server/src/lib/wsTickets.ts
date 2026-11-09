import { randomBytes } from 'node:crypto'
import { Prisma } from '../generated/prisma/client.js'
import { prisma } from '../prisma.js'
import { env } from '../env.js'
import { hashToken } from './jwt.js'

/**
 * One-time passes for opening a tree's socket.
 *
 * The access token used to ride in the upgrade URL, and URLs get written down:
 * proxy access logs, browser history, devtools, test traces. A ticket can take
 * its place there because it is good for one tree, one connection, and seconds.
 *
 * Kept in Postgres rather than Redis. Redis is optional here (see env.ts), and
 * the REST call that mints a ticket and the upgrade that spends it can land on
 * different instances, so only a shared, always-present store works.
 */

/**
 * `sessionExpiresAt` is when the access token behind this request expires. The
 * socket opened with the ticket is closed then, so it cannot outlive the
 * credentials that opened it.
 */
export async function mintWsTicket(treeId: string, userId: string, sessionExpiresAt: Date): Promise<string> {
  const raw = randomBytes(32).toString('base64url')
  const now = Date.now()
  await prisma.$transaction([
    // Unredeemed tickets would otherwise collect forever. The index makes this cheap.
    prisma.wsTicket.deleteMany({ where: { expiresAt: { lt: new Date(now) } } }),
    prisma.wsTicket.create({
      data: { tokenHash: hashToken(raw), userId, treeId, expiresAt: new Date(now + env.wsTicketTtlMs), sessionExpiresAt },
    }),
  ])
  return raw
}

/**
 * Spends a ticket. Null for anything that cannot open this tree's socket:
 * unknown, already spent, expired, or minted for a different tree.
 *
 * The delete is the redemption, so two upgrades racing with one ticket cannot
 * both win: Postgres removes the row once, and the loser gets P2025.
 */
export async function redeemWsTicket(
  raw: string,
  treeId: string,
): Promise<{ userId: string; sessionExpiresAt: Date } | null> {
  if (!raw) return null
  let ticket
  try {
    ticket = await prisma.wsTicket.delete({ where: { tokenHash: hashToken(raw) } })
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2025') return null
    throw err
  }
  if (ticket.treeId !== treeId || ticket.expiresAt.getTime() <= Date.now()) return null
  return { userId: ticket.userId, sessionExpiresAt: ticket.sessionExpiresAt }
}
