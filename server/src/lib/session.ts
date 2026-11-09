import type { Response } from 'express'
import type { Prisma, User } from '../generated/prisma/client.js'
import { prisma } from '../prisma.js'
import { generateRefreshToken, signAccessToken } from './jwt.js'
import { randomDisplayName } from './displayName.js'
import { serializeUser } from './userView.js'
import { env } from '../env.js'

export { serializeUser, type WireUser } from './userView.js'

/**
 * Where every route that proves who someone is ends: phone sign-in, dev-login
 * and refresh today, the email routes next. Whichever method it was, the
 * result is the same account, the same refresh cookie and the same
 * `{ accessToken, user }`, so nothing past the auth router can tell them apart.
 */

export const REFRESH_COOKIE = 'rt'
const REFRESH_COOKIE_PATH = '/api/auth'

function setRefreshCookie(res: Response, raw: string, expiresAt: Date) {
  res.cookie(REFRESH_COOKIE, raw, {
    httpOnly: true,
    secure: env.isProduction,
    sameSite: 'lax',
    path: REFRESH_COOKIE_PATH,
    expires: expiresAt,
  })
}

export function clearRefreshCookie(res: Response) {
  res.clearCookie(REFRESH_COOKIE, { path: REFRESH_COOKIE_PATH })
}

/**
 * Gives an account a name the first time it needs one.
 *
 * A new account has a phone number or an email address and nothing else, and
 * neither is what a collaborator should see. Filling it here rather than in a
 * migration keeps the word lists in one place: a backfill would have to copy
 * them into immutable SQL, where they could never be corrected.
 *
 * Every path that mints or restores a session goes through this, so the `user`
 * on the wire always carries a name — the client's AuthUser.name is typed
 * non-null on the strength of it. A row nobody signs in with again keeps its
 * null, which is why member lists still handle one.
 *
 * Two concurrent logins could both generate; last write wins and both are names.
 */
export async function ensureDisplayName(user: User): Promise<User> {
  if (user.name) return user
  return prisma.user.update({ where: { id: user.id }, data: { name: randomDisplayName() } })
}

/**
 * Signs `user` in: fills a missing display name, creates a refresh token, sets
 * the cookie and answers `{ accessToken, user }`.
 *
 * `rotating` is the id of the refresh token this one replaces. It is revoked in
 * the same transaction the new one is created in, so a refresh never leaves an
 * account with both or neither.
 */
export async function startSession(res: Response, user: User, opts: { rotating?: string } = {}): Promise<void> {
  const named = await ensureDisplayName(user)

  const refresh = generateRefreshToken()
  const create = prisma.refreshToken.create({
    data: { userId: named.id, tokenHash: refresh.hash, expiresAt: refresh.expiresAt },
  })
  if (opts.rotating) {
    await prisma.$transaction([
      prisma.refreshToken.update({ where: { id: opts.rotating }, data: { revokedAt: new Date() } }),
      create,
    ])
  } else {
    await create
  }
  setRefreshCookie(res, refresh.raw, refresh.expiresAt)
  res.json({ accessToken: signAccessToken({ sub: named.id }), user: serializeUser(named) })
}

/**
 * Signs the account out everywhere, by revoking every refresh token it still
 * has, except the one whose hash is `exceptTokenHash` when one is given: a
 * password change keeps the session it was made from. Access tokens already
 * issued run out on their own, within the hour.
 *
 * Pass `tx` to make it part of a larger transaction.
 */
export async function revokeSessions(
  userId: string,
  opts: { exceptTokenHash?: string } = {},
  tx: Prisma.TransactionClient = prisma,
): Promise<void> {
  await tx.refreshToken.updateMany({
    where: {
      userId,
      revokedAt: null,
      ...(opts.exceptTokenHash ? { tokenHash: { not: opts.exceptTokenHash } } : {}),
    },
    data: { revokedAt: new Date() },
  })
}
