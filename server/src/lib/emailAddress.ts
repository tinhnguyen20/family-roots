/**
 * The rules an email address meets before it is stored or matched.
 *
 * Every address is stored trimmed and lower-cased, and matched in that form,
 * so "Ada@Example.com " signs in to ada@example.com. The shape check is
 * deliberately loose; whether an address reaches anyone is what the
 * confirmation email is for.
 *
 * Mirrored on the client by src/auth/email.ts, with the same copy. Nothing is
 * shared between the two, so the duplication is deliberate: change one, change
 * the other. The length cap is server-only; it keeps a stored address within
 * what a mail server would accept at all.
 *
 * Pure, so it is unit-tested without a database.
 */

export type EmailCheck = { ok: true; email: string } | { ok: false; error: string }

/** One @, something before it, and a dot with something either side after it. No spaces. */
const SHAPE = /^[^\s@]+@[^\s@.][^\s@]*\.[^\s@]+$/
/** The longest address SMTP carries (RFC 5321's path limit, less the brackets). */
const MAX_EMAIL = 254

export function normalizeEmail(raw: string): string {
  return raw.trim().toLowerCase()
}

/** The address as it is stored, or the interface copy saying why not. */
export function checkEmailAddress(raw: string): EmailCheck {
  const email = normalizeEmail(raw)
  if (email.length === 0) return { ok: false, error: 'enter your email address' }
  if (email.length > MAX_EMAIL || !SHAPE.test(email)) {
    return { ok: false, error: "that doesn't look like an email address" }
  }
  return { ok: true, email }
}
