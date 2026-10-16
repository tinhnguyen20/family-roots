import { Router } from 'express'
import rateLimit from 'express-rate-limit'
import type { User } from '@prisma/client'
import { prisma } from '../prisma.js'
import { checkVerification, startVerification } from '../lib/twilio.js'
import { generateRefreshToken, hashRefreshToken, signAccessToken } from '../lib/jwt.js'
import { randomDisplayName } from '../lib/displayName.js'
import { devLoginSchema, otpCheckSchema, otpStartSchema, updateMeSchema } from '../lib/validation.js'
import { findTestUserByKey, tryLoadTestFixtures } from '../lib/testUsers.js'
import { requireAuth } from '../middleware/auth.js'
import { env } from '../env.js'

export const authRouter = Router()

const REFRESH_COOKIE = 'rt'
const REFRESH_COOKIE_PATH = '/api/auth'

function setRefreshCookie(res: import('express').Response, raw: string, expiresAt: Date) {
  res.cookie(REFRESH_COOKIE, raw, {
    httpOnly: true,
    secure: env.isProduction,
    sameSite: 'lax',
    path: REFRESH_COOKIE_PATH,
    expires: expiresAt,
  })
}

/**
 * Gives an account a name the first time it needs one.
 *
 * Signing up produces a row with a phone number and nothing else, and a phone
 * number is not what a collaborator should see. Filling it here rather than in a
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
async function ensureDisplayName(user: User): Promise<User> {
  if (user.name) return user
  return prisma.user.update({ where: { id: user.id }, data: { name: randomDisplayName() } })
}

// Cheap per-phone cooldown so one phone can't trigger unlimited Twilio sends;
// express-rate-limit (per IP) below covers the broader abuse case.
const lastSentAt = new Map<string, number>()
const OTP_COOLDOWN_MS = 30_000

const otpStartLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 10, standardHeaders: true, legacyHeaders: false })
const otpCheckLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 20, standardHeaders: true, legacyHeaders: false })

authRouter.post('/otp/start', otpStartLimiter, async (req, res) => {
  const { phone } = otpStartSchema.parse(req.body)

  const last = lastSentAt.get(phone)
  if (last && Date.now() - last < OTP_COOLDOWN_MS) {
    return res.status(429).json({ error: 'Please wait before requesting another code' })
  }

  await startVerification(phone)
  lastSentAt.set(phone, Date.now())
  res.json({ ok: true })
})

authRouter.post('/otp/check', otpCheckLimiter, async (req, res) => {
  const { phone, code } = otpCheckSchema.parse(req.body)

  const check = await checkVerification(phone, code)
  if (check.status !== 'approved') {
    return res.status(401).json({ error: 'Incorrect or expired code' })
  }

  const user = await ensureDisplayName(
    await prisma.user.upsert({
      where: { phone },
      update: {},
      create: { phone },
    }),
  )

  const accessToken = signAccessToken({ sub: user.id, phone: user.phone })
  const refresh = generateRefreshToken()
  await prisma.refreshToken.create({
    data: { userId: user.id, tokenHash: refresh.hash, expiresAt: refresh.expiresAt },
  })
  setRefreshCookie(res, refresh.raw, refresh.expiresAt)

  res.json({ accessToken, user: { id: user.id, phone: user.phone, name: user.name } })
})

authRouter.post('/refresh', async (req, res) => {
  const raw = req.cookies?.[REFRESH_COOKIE] as string | undefined
  if (!raw) return res.status(401).json({ error: 'No refresh token' })

  const hash = hashRefreshToken(raw)
  const existing = await prisma.refreshToken.findUnique({ where: { tokenHash: hash }, include: { user: true } })
  if (!existing || existing.revokedAt || existing.expiresAt < new Date()) {
    res.clearCookie(REFRESH_COOKIE, { path: REFRESH_COOKIE_PATH })
    return res.status(401).json({ error: 'Invalid refresh token' })
  }

  const next = generateRefreshToken()
  await prisma.$transaction([
    prisma.refreshToken.update({ where: { id: existing.id }, data: { revokedAt: new Date() } }),
    prisma.refreshToken.create({
      data: { userId: existing.userId, tokenHash: next.hash, expiresAt: next.expiresAt },
    }),
  ])
  setRefreshCookie(res, next.raw, next.expiresAt)

  const user = await ensureDisplayName(existing.user)
  const accessToken = signAccessToken({ sub: user.id, phone: user.phone })
  res.json({ accessToken, user: { id: user.id, phone: user.phone, name: user.name } })
})

authRouter.post('/logout', async (req, res) => {
  const raw = req.cookies?.[REFRESH_COOKIE] as string | undefined
  if (raw) {
    const hash = hashRefreshToken(raw)
    await prisma.refreshToken.updateMany({ where: { tokenHash: hash, revokedAt: null }, data: { revokedAt: new Date() } })
  }
  res.clearCookie(REFRESH_COOKIE, { path: REFRESH_COOKIE_PATH })
  res.json({ ok: true })
})

// Skips OTP for the test users defined in test-users.json at the repo root.
// Which phones exist is the fixture file's business, not this route's: an
// unlisted phone is rejected, so this can never mint a session for a real one.
authRouter.post('/dev-login', async (req, res) => {
  if (env.isProduction) return res.status(404).json({ error: 'Not found' })

  const { key } = devLoginSchema.parse(req.body ?? {})
  const testUser = key ? findTestUserByKey(key) : tryLoadTestFixtures()?.users[0]
  if (!testUser) {
    return res.status(404).json({ error: key ? `No test user with key "${key}"` : 'No test users defined' })
  }

  // `update: {}` on purpose: a dev user renamed through the app keeps that name
  // across sign-ins, the same as a real one. test-users.json seeds the name, it
  // does not own it.
  const user = await ensureDisplayName(
    await prisma.user.upsert({
      where: { phone: testUser.phone },
      update: {},
      create: { phone: testUser.phone, name: testUser.name },
    }),
  )

  const accessToken = signAccessToken({ sub: user.id, phone: user.phone })
  const refresh = generateRefreshToken()
  await prisma.refreshToken.create({
    data: { userId: user.id, tokenHash: refresh.hash, expiresAt: refresh.expiresAt },
  })
  setRefreshCookie(res, refresh.raw, refresh.expiresAt)

  res.json({ accessToken, user: { id: user.id, phone: user.phone, name: user.name } })
})

authRouter.get('/me', requireAuth, async (req, res) => {
  const found = await prisma.user.findUnique({ where: { id: req.user!.sub } })
  if (!found) return res.status(404).json({ error: 'User not found' })
  const user = await ensureDisplayName(found)
  res.json({ user: { id: user.id, phone: user.phone, name: user.name } })
})

// The name other people see while collaborating. A plain row update rather than
// an emitTreeEvent: the WAL is the recovery log for tree data, and an account is
// not tree data. Nothing reissues the token either — the JWT carries only
// { sub, phone }, so a rename leaves the session it was made in valid.
authRouter.patch('/me', requireAuth, async (req, res) => {
  const { name } = updateMeSchema.parse(req.body)
  const user = await prisma.user.update({ where: { id: req.user!.sub }, data: { name } })
  res.json({ user: { id: user.id, phone: user.phone, name: user.name } })
})
