import type { User } from '../generated/prisma/client.js'

/**
 * The `user` every session route, GET /me and PATCH /me answer with. The
 * shape is fixed by docs/specs/email-password-sign-in/README.md; the client's
 * AuthUser mirrors it.
 *
 * `confirmBy` being non-null is the one test, here and in the client, for an
 * unconfirmed account. Nothing combines the other fields to work it out.
 */
export interface WireUser {
  id: string
  name: string | null
  phone: string | null
  email: string | null
  emailConfirmed: boolean
  /** ISO date-time. */
  confirmBy: string | null
}

/**
 * Picks the fields named above and nothing else, so the password hash and the
 * pause counters can never ride along on a response.
 *
 * Pure, and imports no prisma client, so the test suite needs no database.
 * Routes reach it through lib/session.ts.
 */
export function serializeUser(
  user: Pick<User, 'id' | 'name' | 'phone' | 'email' | 'emailConfirmedAt' | 'confirmBy'>,
): WireUser {
  return {
    id: user.id,
    name: user.name,
    phone: user.phone,
    email: user.email,
    emailConfirmed: user.emailConfirmedAt !== null,
    confirmBy: user.confirmBy?.toISOString() ?? null,
  }
}
