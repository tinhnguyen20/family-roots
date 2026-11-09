import type { Prisma, User } from '../generated/prisma/client.js'

/**
 * Takes the account's row lock for the rest of `tx` and reads the row as it
 * now stands; null if the account is gone.
 *
 * Everything that decides an account's fate on what its row says takes this
 * same lock first: confirming an email, the purge's re-check, the pause.
 * Postgres then runs them one after another, so a confirmation and a purge of
 * the same account cannot interleave, and whichever comes second sees what the
 * first wrote.
 */
export async function lockAccount(tx: Prisma.TransactionClient, id: string): Promise<User | null> {
  await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${id} FOR UPDATE`
  return tx.user.findUnique({ where: { id } })
}
