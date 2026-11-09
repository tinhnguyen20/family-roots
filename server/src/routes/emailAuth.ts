import { Router, type Response } from 'express'
import rateLimit from 'express-rate-limit'
import { Prisma, type User } from '../generated/prisma/client.js'
import { prisma } from '../prisma.js'
import { env } from '../env.js'
import { serializeUser, startSession } from '../lib/session.js'
import { checkPasswordRules, hashPassword } from '../lib/password.js'
import { checkEmailAddress, normalizeEmail } from '../lib/emailAddress.js'
import { issueEmailLink, lastLinkAt, consumeEmailLink } from '../lib/emailLinks.js'
import { lockAccount } from '../lib/accountLock.js'
import { confirmByFrom } from '../lib/confirmByDay.js'
import { ALREADY_HAS_EMAIL, BAD_LINK, EMAIL_TAKEN, PASSWORD_PAUSED, WRONG_EMAIL_OR_PASSWORD } from '../lib/authCopy.js'
import { attemptPassword } from '../lib/passwordAttempt.js'
import { correctEmailSchema, emailCredentialsSchema, emailLinkSchema } from '../lib/validation.js'
import { requireMethod } from '../middleware/requireMethod.js'
import { requireAuth } from '../middleware/auth.js'
import { HttpError } from '../middleware/errorHandler.js'
import { mailer } from '../mail/appMailer.js'
import { sendAfterResponse } from '../mail/mailer.js'
import { confirmEmailMessage } from '../mail/messages.js'
import { confirmLink } from '../mail/links.js'

/**
 * The email method: an address and a password. Mounted under /api/auth beside
 * the phone routes, and every route here starts with requireMethod('email'),
 * so with email off none of them is there.
 *
 * Nothing here logs a password, a hash, a token or a link. The console mailer
 * prints links, and it never runs in production.
 */
export const emailAuthRouter = Router()

const MINUTE = 60 * 1000

// Per IP and in memory, like the OTP limiters: they slow bulk probing from one
// place. The per-account pause (lib/passwordPause.ts) is what holds across instances.
export function perIpLimiter(windowMs: number, limit: number) {
  return rateLimit({
    windowMs,
    limit,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'too many tries from here. wait a few minutes and try again' },
  })
}

const signUpLimiter = perIpLimiter(60 * MINUTE, 10)
const signInLimiter = perIpLimiter(15 * MINUTE, 20)
/** For every route that spends an emailed link: confirm here, and reset. One budget for both. */
export const linkLimiter = perIpLimiter(15 * MINUTE, 20)
// Each correction mails whatever address it is given, so without a cap one
// signed-in account could send any number of emails to anyone.
const correctionLimiter = perIpLimiter(60 * MINUTE, 10)
// Adding an email mails the address too, and hashes the password.
const addEmailLimiter = perIpLimiter(60 * MINUTE, 10)

/** Asking for a new confirmation link: once a minute per account, counted in Postgres so it holds across instances. */
const RESEND_AFTER_MS = MINUTE

/** A new address and password, normalised and checked, or a 400 in interface copy. */
function newCredentials(body: unknown): { email: string; password: string } {
  const { email: raw, password } = emailCredentialsSchema.parse(body)
  const address = checkEmailAddress(raw)
  if (!address.ok) throw new HttpError(400, address.error)
  const rules = checkPasswordRules(password, { email: address.email })
  if (!rules.ok) throw new HttpError(400, rules.message)
  return { email: address.email, password }
}

export function isUniqueViolation(err: unknown): boolean {
  return err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002'
}

/** Mails a confirmation link once the response is written. States the confirm-by date when there is one. */
function sendConfirmation(res: Response, account: Pick<User, 'id' | 'confirmBy'> & { email: string }, token: string) {
  sendAfterResponse(
    res,
    mailer,
    { to: account.email, ...confirmEmailMessage({ link: confirmLink(env.clientOrigin, token), confirmBy: account.confirmBy }) },
    { accountId: account.id },
  )
}

// Signs in straight away, unconfirmed, so a new account can start a tree at
// once. Saying the address is taken does reveal that it has an account; the
// spec accepts that for sign-up, and the limiter slows anyone probing.
emailAuthRouter.post('/email/signup', requireMethod('email'), signUpLimiter, async (req, res) => {
  const { email, password } = newCredentials(req.body)

  // Spares the hashing for an address that is plainly taken. The unique index
  // below is what decides, when two sign-ups race for one address.
  if (await prisma.user.findUnique({ where: { email }, select: { id: true } })) throw new HttpError(409, EMAIL_TAKEN)

  const passwordHash = await hashPassword(password)
  // CONFIRM_GRACE_DAYS is read here and nowhere else, so changing it moves no
  // existing date. The deadline is the end of a whole day everywhere, so the
  // day the account is told is true wherever it reads it (lib/confirmByDay.ts).
  const confirmBy = confirmByFrom(new Date(), env.confirmGraceDays)
  let created: { user: User; token: string }
  try {
    created = await prisma.$transaction(async (tx) => {
      const user = await tx.user.create({ data: { email, passwordHash, confirmBy } })
      const token = await issueEmailLink({ userId: user.id, purpose: 'CONFIRM_EMAIL', address: email }, tx)
      return { user, token }
    })
  } catch (err) {
    if (isUniqueViolation(err)) throw new HttpError(409, EMAIL_TAKEN)
    throw err
  }

  sendConfirmation(res, { ...created.user, email }, created.token)
  await startSession(res, created.user)
})

// Every miss is one 401 with one body: no account, no password on it, or the
// wrong one. A paused account answers 429 whatever was typed, and its password
// is not checked. Phone sign-in never looks at the pause.
emailAuthRouter.post('/email/login', requireMethod('email'), signInLimiter, async (req, res) => {
  const { email, password } = emailCredentialsSchema.parse(req.body)
  // No shape check: an address that could not have an account is just a miss.
  const account = await prisma.user.findUnique({ where: { email: normalizeEmail(email) } })
  const attempt = await attemptPassword(account, password)
  if (attempt === 'paused') throw new HttpError(429, PASSWORD_PAUSED)
  if (attempt === 'wrong' || !account) throw new HttpError(401, WRONG_EMAIL_OR_PASSWORD)
  await startSession(res, account)
})

// POST only: the link opens a page in the app, which posts the token, so a mail
// scanner that opens links cannot use one up. Confirming needs no session and
// makes none, so a forwarded link signs nobody in. Every refusal is one 400.
emailAuthRouter.post('/email/confirm', requireMethod('email'), linkLimiter, async (req, res) => {
  const parsed = emailLinkSchema.safeParse(req.body)
  const confirmed =
    parsed.success &&
    (await consumeEmailLink(parsed.data.token, 'CONFIRM_EMAIL', (tx, account) =>
      // One write: the email is confirmed and the account is safe from the purge together.
      tx.user.update({ where: { id: account.id }, data: { emailConfirmedAt: new Date(), confirmBy: null } }),
    ))
  if (!confirmed) throw new HttpError(400, BAD_LINK)
  res.json({ ok: true })
})

// A fresh confirmation link, which voids the earlier ones.
emailAuthRouter.post('/me/email/resend', requireMethod('email'), requireAuth, async (req, res) => {
  const { account, token } = await prisma.$transaction(async (tx) => {
    // Under the lock, two requests at once cannot both find the last link old enough.
    const account = await lockAccount(tx, req.user!.sub)
    if (!account) throw new HttpError(404, 'User not found')
    if (!account.email) throw new HttpError(400, 'this account has no email address')
    if (account.emailConfirmedAt) throw new HttpError(409, 'your email is already confirmed')
    const last = await lastLinkAt(tx, account.id, 'CONFIRM_EMAIL')
    if (last && Date.now() - last.getTime() < RESEND_AFTER_MS) throw new HttpError(429, 'you can ask again in a minute')
    const token = await issueEmailLink({ userId: account.id, purpose: 'CONFIRM_EMAIL', address: account.email }, tx)
    return { account: { ...account, email: account.email }, token }
  })
  sendConfirmation(res, account, token)
  res.json({ ok: true })
})

// Corrects a mistyped address while it is unconfirmed: on an account made by
// email sign-up, or on a phone account that added one. A confirmed address
// never changes. The confirm-by date stays where it was, so correcting cannot
// buy time.
emailAuthRouter.patch('/me/email', requireMethod('email'), correctionLimiter, requireAuth, async (req, res) => {
  const address = checkEmailAddress(correctEmailSchema.parse(req.body).email)
  if (!address.ok) throw new HttpError(400, address.error)
  const email = address.email

  let corrected: { user: User; token: string | null }
  try {
    corrected = await prisma.$transaction(async (tx) => {
      const account = await lockAccount(tx, req.user!.sub)
      if (!account) throw new HttpError(404, 'User not found')
      if (!account.email) throw new HttpError(400, 'this account has no email address')
      if (account.emailConfirmedAt) throw new HttpError(409, 'a confirmed email address cannot be changed')
      // The same address is no correction, and must not become a way round the
      // resend limit.
      if (account.email === email) return { user: account, token: null }
      const user = await tx.user.update({ where: { id: account.id }, data: { email } })
      const token = await issueEmailLink({ userId: account.id, purpose: 'CONFIRM_EMAIL', address: email }, tx)
      return { user, token }
    })
  } catch (err) {
    if (isUniqueViolation(err)) throw new HttpError(409, EMAIL_TAKEN)
    throw err
  }

  if (corrected.token) sendConfirmation(res, { ...corrected.user, email }, corrected.token)
  res.json({ user: serializeUser(corrected.user) })
})

// An email and a password together, on an account that has no email: a phone
// account. Password sign-in works at once. It sets no confirm-by date, since a
// phone account is confirmed already, so the email it sends states none.
emailAuthRouter.post('/me/email', requireMethod('email'), addEmailLimiter, requireAuth, async (req, res) => {
  const { email, password } = newCredentials(req.body)

  // Spares the hashing when the answer is plainly no. The lock and the unique
  // index below are what decide, when two requests race.
  const [account, holder] = await Promise.all([
    prisma.user.findUnique({ where: { id: req.user!.sub }, select: { email: true } }),
    prisma.user.findUnique({ where: { email }, select: { id: true } }),
  ])
  if (!account) throw new HttpError(404, 'User not found')
  if (account.email) throw new HttpError(409, ALREADY_HAS_EMAIL)
  if (holder) throw new HttpError(409, EMAIL_TAKEN)

  const passwordHash = await hashPassword(password)
  let added: { user: User; token: string }
  try {
    added = await prisma.$transaction(async (tx) => {
      const account = await lockAccount(tx, req.user!.sub)
      if (!account) throw new HttpError(404, 'User not found')
      if (account.email) throw new HttpError(409, ALREADY_HAS_EMAIL)
      const user = await tx.user.update({ where: { id: account.id }, data: { email, passwordHash } })
      const token = await issueEmailLink({ userId: account.id, purpose: 'CONFIRM_EMAIL', address: email }, tx)
      return { user, token }
    })
  } catch (err) {
    if (isUniqueViolation(err)) throw new HttpError(409, EMAIL_TAKEN)
    throw err
  }

  sendConfirmation(res, { ...added.user, email }, added.token)
  res.json({ user: serializeUser(added.user) })
})
