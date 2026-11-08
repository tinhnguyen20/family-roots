import { Router } from 'express'
import rateLimit from 'express-rate-limit'
import { prisma } from '../prisma.js'
import { checkVerification, startVerification } from '../lib/twilio.js'
import { hashRefreshToken } from '../lib/jwt.js'
import { clearRefreshCookie, ensureDisplayName, REFRESH_COOKIE, serializeUser, startSession } from '../lib/session.js'
import { devLoginSchema, otpCheckSchema, otpStartSchema, updateMeSchema } from '../lib/validation.js'
import { findTestUserByKey, tryLoadTestFixtures } from '../lib/testUsers.js'
import { requireAuth } from '../middleware/auth.js'
import { requireMethod } from '../middleware/requireMethod.js'
import { env } from '../env.js'

export const authRouter = Router()

// Which methods are on, for the sign-in screen to draw. The screen leaving one
// out is not what keeps it shut: requireMethod on its routes is.
authRouter.get('/methods', (_req, res) => {
  res.json(env.authMethods)
})

// Cheap per-phone cooldown so one phone can't trigger unlimited Twilio sends;
// express-rate-limit (per IP) below covers the broader abuse case.
const lastSentAt = new Map<string, number>()
const OTP_COOLDOWN_MS = 30_000

const otpStartLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 10, standardHeaders: true, legacyHeaders: false })
const otpCheckLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 20, standardHeaders: true, legacyHeaders: false })

authRouter.post('/otp/start', requireMethod('phone'), otpStartLimiter, async (req, res) => {
  const { phone } = otpStartSchema.parse(req.body)

  const last = lastSentAt.get(phone)
  if (last && Date.now() - last < OTP_COOLDOWN_MS) {
    return res.status(429).json({ error: 'Please wait before requesting another code' })
  }

  await startVerification(phone)
  lastSentAt.set(phone, Date.now())
  res.json({ ok: true })
})

authRouter.post('/otp/check', requireMethod('phone'), otpCheckLimiter, async (req, res) => {
  const { phone, code } = otpCheckSchema.parse(req.body)

  const check = await checkVerification(phone, code)
  if (check.status !== 'approved') {
    return res.status(401).json({ error: 'Incorrect or expired code' })
  }

  const user = await prisma.user.upsert({
    where: { phone },
    update: {},
    create: { phone },
  })
  await startSession(res, user)
})

authRouter.post('/refresh', async (req, res) => {
  const raw = req.cookies?.[REFRESH_COOKIE] as string | undefined
  if (!raw) return res.status(401).json({ error: 'No refresh token' })

  const hash = hashRefreshToken(raw)
  const existing = await prisma.refreshToken.findUnique({ where: { tokenHash: hash }, include: { user: true } })
  if (!existing || existing.revokedAt || existing.expiresAt < new Date()) {
    clearRefreshCookie(res)
    return res.status(401).json({ error: 'Invalid refresh token' })
  }

  await startSession(res, existing.user, { rotating: existing.id })
})

authRouter.post('/logout', async (req, res) => {
  const raw = req.cookies?.[REFRESH_COOKIE] as string | undefined
  if (raw) {
    const hash = hashRefreshToken(raw)
    await prisma.refreshToken.updateMany({ where: { tokenHash: hash, revokedAt: null }, data: { revokedAt: new Date() } })
  }
  clearRefreshCookie(res)
  res.json({ ok: true })
})

// Skips OTP for the test users defined in test-users.json at the repo root.
// Which phones exist is the fixture file's business, not this route's: an
// unlisted phone is rejected, so this can never mint a session for a real one.
// Not behind requireMethod: local testing signs in this way whatever is on.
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
  const user = await prisma.user.upsert({
    where: { phone: testUser.phone },
    update: {},
    create: { phone: testUser.phone, name: testUser.name },
  })
  await startSession(res, user)
})

authRouter.get('/me', requireAuth, async (req, res) => {
  const found = await prisma.user.findUnique({ where: { id: req.user!.sub } })
  if (!found) return res.status(404).json({ error: 'User not found' })
  res.json({ user: serializeUser(await ensureDisplayName(found)) })
})

// The name other people see while collaborating. A plain row update rather than
// an emitTreeEvent: the WAL is the recovery log for tree data, and an account is
// not tree data. Nothing reissues the token either — the JWT carries only
// { sub }, so a rename leaves the session it was made in valid.
authRouter.patch('/me', requireAuth, async (req, res) => {
  const { name } = updateMeSchema.parse(req.body)
  const user = await prisma.user.update({ where: { id: req.user!.sub }, data: { name } })
  res.json({ user: serializeUser(user) })
})
