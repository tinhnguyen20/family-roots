import type { User } from '../generated/prisma/client.js'
import { prisma } from '../prisma.js'
import { lockAccount } from './accountLock.js'
import { hashPassword, needsRehash, verifyAgainstDummy, verifyPassword } from './password.js'
import { afterWrongPassword, isPaused, PAUSE_CLEARED } from './passwordPause.js'

export type PasswordAttempt = 'right' | 'wrong' | 'paused'

/**
 * Checks a password someone typed for `account`, and keeps the per-account
 * pause (lib/passwordPause.ts) up to date: for sign-in, and for anything else
 * that asks for the current password.
 *
 * - `paused`: the account is paused, and the password was not even looked at.
 * - `wrong`: no such account, an account with no password, or the wrong one.
 *   A missing account still costs a hash, so a miss on the address takes as
 *   long as a miss on the password. A wrong password counts towards the pause.
 * - `right`: the count and any pause are cleared, and a hash made with weaker
 *   parameters than today's is replaced.
 *
 * The hashing happens outside the account's row lock; the writes happen under
 * it, against the row as it then stands.
 */
export async function attemptPassword(account: User | null, password: string): Promise<PasswordAttempt> {
  if (account && isPaused(account, new Date())) return 'paused'
  const hash = account?.passwordHash
  if (!account || !hash) {
    await verifyAgainstDummy(password)
    return 'wrong'
  }

  if (!(await verifyPassword(hash, password))) {
    await prisma.$transaction(async (tx) => {
      const row = await lockAccount(tx, account.id)
      if (row) await tx.user.update({ where: { id: row.id }, data: afterWrongPassword(row, new Date()) })
    })
    return 'wrong'
  }

  const rehashed = needsRehash(hash) ? await hashPassword(password) : null
  return prisma.$transaction(async (tx) => {
    const row = await lockAccount(tx, account.id)
    // The password changed while this one was being checked (a reset, say,
    // which is meant to shut out whoever knew the old one). Not a wrong
    // password, so it does not count, but it signs nobody in.
    if (!row || row.passwordHash !== hash) return 'wrong'
    // Paused by a burst of wrong passwords that landed meanwhile.
    if (isPaused(row, new Date())) return 'paused'
    if (row.failedPasswordAttempts !== 0 || row.passwordPausedUntil || rehashed) {
      await tx.user.update({
        where: { id: row.id },
        data: { ...PAUSE_CLEARED, ...(rehashed ? { passwordHash: rehashed } : {}) },
      })
    }
    return 'right'
  })
}
