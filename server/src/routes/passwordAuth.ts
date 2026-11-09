import { Router } from 'express'
import { prisma } from '../prisma.js'
import { env } from '../env.js'
import { normalizeEmail } from '../lib/emailAddress.js'
import { consumeEmailLink, issueEmailLink, usableLinkAddress } from '../lib/emailLinks.js'
import { createCooldown } from '../lib/cooldown.js'
import { checkPasswordRules, hashPassword, verifyPassword } from '../lib/password.js'
import { PAUSE_CLEARED } from '../lib/passwordPause.js'
import { attemptPassword } from '../lib/passwordAttempt.js'
import { lockAccount } from '../lib/accountLock.js'
import { hashRefreshToken } from '../lib/jwt.js'
import { REFRESH_COOKIE, revokeSessions, startSession } from '../lib/session.js'
import { BAD_LINK, CURRENT_PASSWORD_WRONG, PASSWORD_PAUSED } from '../lib/authCopy.js'
import { changePasswordSchema, forgotPasswordSchema, resetPasswordSchema } from '../lib/validation.js'
import { requireMethod } from '../middleware/requireMethod.js'
import { requireAuth } from '../middleware/auth.js'
import { HttpError } from '../middleware/errorHandler.js'
import { mailer } from '../mail/appMailer.js'
import { logSendFailure, sendAfterResponse } from '../mail/mailer.js'
import { passwordChangedMessage, resetPasswordMessage } from '../mail/messages.js'
import { resetLink } from '../mail/links.js'
import { linkLimiter, perIpLimiter } from './emailAuth.js'

/**
 * Resetting a forgotten password, and changing a known one. Part of the email
 * method, so every route starts with requireMethod('email'), as in
 * emailAuth.ts.
 *
 * Nothing here logs a password, a hash, a token, a link or an address.
 */
export const passwordRouter = Router()

const MINUTE = 60 * 1000

const forgotLimiter = perIpLimiter(15 * MINUTE, 5)
// A change that gets past the current password costs two hashes, and the pause
// only counts wrong ones.
const changePasswordLimiter = perIpLimiter(15 * MINUTE, 20)
/** One reset email a minute per address typed, in memory per instance like the OTP cooldown. */
const resetEmailCooldown = createCooldown(MINUTE)

/**
 * A reset link for the account whose email is `email`, voiding its earlier
 * ones; null if no account has it. A phone account has no email, so nothing
 * typed finds one.
 */
async function issueResetLink(email: string): Promise<{ accountId: string; token: string } | null> {
  const account = await prisma.user.findUnique({ where: { email }, select: { id: true } })
  if (!account) return null
  const token = await issueEmailLink({ userId: account.id, purpose: 'RESET_PASSWORD', address: email })
  return { accountId: account.id, token }
}

// One reply, sent before anything is looked up, so neither what it says nor
// how long it took tells an address with an account from one without. The
// cooldown is keyed by the address typed and checked before the lookup for
// the same reason. Whatever happens after the reply is only logged.
passwordRouter.post('/password/forgot', requireMethod('email'), forgotLimiter, async (req, res) => {
  const email = normalizeEmail(forgotPasswordSchema.parse(req.body).email)
  res.json({ ok: true })
  if (!resetEmailCooldown.take(email)) return

  const link = await issueResetLink(email).catch((err: unknown) => {
    // The class only: Prisma's messages can quote the query, address and all.
    console.error(`[auth] reset link not issued: ${err instanceof Error ? err.name : typeof err}`)
    return null
  })
  if (!link) return
  mailer
    .send({ to: email, ...resetPasswordMessage({ link: resetLink(env.clientOrigin, link.token) }) })
    .catch((err: unknown) => logSendFailure(link.accountId, err))
})

// POST only, like confirming: the link opens a page in the app that asks for
// the new password and posts it with the token. Whoever can read the inbox the
// link went to gets the account, which is how the real owner of an address
// takes it back from someone who signed up with it: the reset confirms the
// address and signs everyone else out.
passwordRouter.post('/password/reset', requireMethod('email'), linkLimiter, async (req, res) => {
  const { token, password } = resetPasswordSchema.parse(req.body)
  // A spent link is told apart from a refused password by the message alone
  // (the client's linkPages.ts), so it is decided first and always reads the same.
  const address = await usableLinkAddress(token, 'RESET_PASSWORD')
  if (!address) throw new HttpError(400, BAD_LINK)
  const rules = checkPasswordRules(password, { email: address })
  if (!rules.ok) throw new HttpError(400, rules.message)

  // Hashed before the transaction, so the row lock is not held while it runs.
  const passwordHash = await hashPassword(password)
  const account = await consumeEmailLink(token, 'RESET_PASSWORD', async (tx, locked) => {
    const user = await tx.user.update({
      where: { id: locked.id },
      data: {
        passwordHash,
        ...PAUSE_CLEARED,
        // Opening the link proves the inbox, as a confirmation link would.
        ...(locked.emailConfirmedAt ? {} : { emailConfirmedAt: new Date(), confirmBy: null }),
      },
    })
    await revokeSessions(locked.id, {}, tx)
    return user
  })
  if (!account) throw new HttpError(400, BAD_LINK)

  sendAfterResponse(res, mailer, { to: address, ...passwordChangedMessage() }, { accountId: account.id })
  await startSession(res, account)
})

// Asks for the current password, so someone at an unlocked laptop cannot
// change it, and a wrong one counts towards the pause as it does at sign-in.
// The session the change is made from stays signed in; every other one is
// signed out.
passwordRouter.post('/me/password', requireMethod('email'), changePasswordLimiter, requireAuth, async (req, res) => {
  const { currentPassword, newPassword } = changePasswordSchema.parse(req.body)
  const account = await prisma.user.findUnique({ where: { id: req.user!.sub } })
  if (!account) throw new HttpError(404, 'User not found')
  const oldHash = account.passwordHash
  if (!oldHash) throw new HttpError(400, 'this account has no password')
  const rules = checkPasswordRules(newPassword, account)
  if (!rules.ok) throw new HttpError(400, rules.message)

  const attempt = await attemptPassword(account, currentPassword)
  if (attempt === 'paused') throw new HttpError(429, PASSWORD_PAUSED)
  if (attempt === 'wrong') throw new HttpError(403, CURRENT_PASSWORD_WRONG)

  const passwordHash = await hashPassword(newPassword)
  const presented = req.cookies?.[REFRESH_COOKIE] as string | undefined
  const changed = await prisma.$transaction(async (tx) => {
    const row = await lockAccount(tx, account.id)
    // A reset that landed while the new password was hashing is meant to shut
    // out whoever knew the old one, this request included. A hash that only
    // attemptPassword's rehash replaced still takes the same password.
    if (!row?.passwordHash) return null
    if (row.passwordHash !== oldHash && !(await verifyPassword(row.passwordHash, currentPassword))) return null
    await tx.user.update({ where: { id: row.id }, data: { passwordHash, ...PAUSE_CLEARED } })
    await revokeSessions(row.id, { exceptTokenHash: presented ? hashRefreshToken(presented) : undefined }, tx)
    return row
  })
  if (!changed) throw new HttpError(403, CURRENT_PASSWORD_WRONG)

  if (changed.email) sendAfterResponse(res, mailer, { to: changed.email, ...passwordChangedMessage() }, { accountId: changed.id })
  res.json({ ok: true })
})
