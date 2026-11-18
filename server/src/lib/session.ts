import type { Response } from 'express'
import type { Prisma, User } from '../generated/prisma/client.js'
import { randomUUID } from 'node:crypto'
import { prisma } from '../prisma.js'
import { generateRefreshToken, hashRefreshToken, signAccessToken } from './jwt.js'
import { refreshVerdict } from './refreshVerdict.js'
import { randomDisplayName } from './displayName.js'
import { serializeUser } from './userView.js'
import { env } from '../env.js'

export { serializeUser, type WireUser } from './userView.js'

/**
 * Where every route that proves who someone is ends: phone sign-in, dev-login
 * and refresh today, the email routes next. Whichever method it was, the
 * result is the same account, the same refresh cookie and the same
 * `{ accessToken, user, expiresAt }`, so nothing past the auth router can tell
 * them apart.
 *
 * A session is one sign-in: a chain of refresh tokens sharing a sessionId and
 * one end, 72 hours after sign-in. Renewal rotates the token but never moves
 * the end.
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

/** The cookie and the body every session route answers with. */
function answer(res: Response, user: User, raw: string, expiresAt: Date) {
  setRefreshCookie(res, raw, expiresAt)
  res.json({
    accessToken: signAccessToken({ sub: user.id }, expiresAt),
    user: serializeUser(user),
    expiresAt: expiresAt.toISOString(),
  })
}

/**
 * Signs `user` in: fills a missing display name, starts a session ending
 * 72 hours from now, sets the cookie and answers `{ accessToken, user, expiresAt }`.
 */
export async function startSession(res: Response, user: User): Promise<void> {
  const named = await ensureDisplayName(user)
  const refresh = generateRefreshToken()
  const expiresAt = new Date(Date.now() + env.sessionLifetimeMs)
  await prisma.refreshToken.create({
    data: { userId: named.id, sessionId: randomUUID(), tokenHash: refresh.hash, expiresAt },
  })
  answer(res, named, refresh.raw, expiresAt)
}

/**
 * Renews the session the refresh cookie `raw` belongs to (see refreshVerdict
 * for the four outcomes). The token is claimed with a conditional update, so of
 * two renewals sent with one cookie exactly one rotates it; the other finds it
 * revoked and is answered as a race.
 */
export async function renewSession(res: Response, raw: string | undefined): Promise<void> {
  if (!raw) {
    clearRefreshCookie(res)
    res.status(401).json({ error: 'No refresh token' })
    return
  }
  const now = new Date()
  type Held = Prisma.RefreshTokenGetPayload<{ include: { user: true } }>
  type Outcome =
    | { verdict: 'renew'; token: Held; raw: string }
    | { verdict: 'reuse'; token: Held }
    | { verdict: 'race' | 'refuse' }
  const outcome = await prisma.$transaction(async (tx): Promise<Outcome> => {
    const token = await tx.refreshToken.findUnique({ where: { tokenHash: hashRefreshToken(raw) }, include: { user: true } })
    const live = token?.revokedAt
      ? await tx.refreshToken.count({ where: { sessionId: token.sessionId, revokedAt: null, expiresAt: { gt: now } } })
      : 0
    const verdict = refreshVerdict(token, live, now, env.refreshReuseGraceMs)
    if (!token || verdict === 'refuse' || verdict === 'race') return { verdict: verdict === 'race' ? 'race' : 'refuse' }

    if (verdict === 'reuse') {
      await tx.refreshToken.updateMany({ where: { sessionId: token.sessionId, revokedAt: null }, data: { revokedAt: now } })
      return { verdict, token }
    }

    const claimed = await tx.refreshToken.updateMany({ where: { id: token.id, revokedAt: null }, data: { revokedAt: now } })
    if (claimed.count === 0) return { verdict: 'race' }
    const next = generateRefreshToken()
    await tx.refreshToken.create({
      data: { userId: token.userId, sessionId: token.sessionId, tokenHash: next.hash, expiresAt: token.expiresAt },
    })
    return { verdict, token, raw: next.raw }
  })

  switch (outcome.verdict) {
    case 'renew': {
      const named = await ensureDisplayName(outcome.token.user)
      answer(res, named, outcome.raw, outcome.token.expiresAt)
      return
    }
    case 'race':
      // The cookie stays: the browser most likely holds the successor already.
      res.status(401).json({ error: 'Refresh token already renewed' })
      return
    case 'reuse':
      // Ids only, as the purge logs: never a phone number or an address.
      console.warn(`[auth] refresh token reused: session ${outcome.token.sessionId} of account ${outcome.token.userId} revoked`)
      clearRefreshCookie(res)
      res.status(401).json({ error: 'Invalid refresh token' })
      return
    case 'refuse':
      clearRefreshCookie(res)
      res.status(401).json({ error: 'Invalid refresh token' })
      return
  }
}

/** Ends the session the refresh cookie `raw` belongs to: every token in it is revoked. */
export async function endSession(raw: string): Promise<void> {
  const token = await prisma.refreshToken.findUnique({ where: { tokenHash: hashRefreshToken(raw) }, select: { sessionId: true } })
  if (!token) return
  await prisma.refreshToken.updateMany({ where: { sessionId: token.sessionId, revokedAt: null }, data: { revokedAt: new Date() } })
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
