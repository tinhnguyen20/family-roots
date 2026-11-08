/**
 * The rules an email address has to satisfy, checked before it is sent.
 *
 * The server stores every address trimmed and lower-cased, and matches on that,
 * so "Me@Example.com " signs in to me@example.com. Normalising here too means the
 * form sends what will be stored.
 *
 * The shape check is deliberately loose: something@something.something. Whether
 * an address really reaches someone is what the confirmation email is for.
 *
 * Pure, so it can be tested without rendering anything.
 */

export type EmailResult = { ok: true; email: string } | { ok: false; error: string }

/** One @, something before it, and a dot with something either side after it. No spaces. */
const SHAPE = /^[^\s@]+@[^\s@.][^\s@]*\.[^\s@]+$/

/** An address as it is stored and compared: trimmed and lower-cased. */
export function normalizeEmail(raw: string): string {
  return raw.trim().toLowerCase()
}

/** Returns the normalised address on success, which is what the caller must send. */
export function validateEmail(raw: string): EmailResult {
  const email = normalizeEmail(raw)
  if (email.length === 0) return { ok: false, error: 'enter your email address' }
  if (!SHAPE.test(email)) return { ok: false, error: "that doesn't look like an email address" }
  return { ok: true, email }
}
