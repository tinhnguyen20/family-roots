/**
 * Passwords: the rules a new one must meet, and how one is stored and checked.
 *
 * Every password is taken in its Unicode NFKC form, for the rules and for the
 * hash alike. The same password typed on two keyboards can arrive as different
 * code points ("é" composed, or "e" plus a combining accent; full-width letters
 * from a CJK keyboard), and without one form it would sign in from one device
 * and not the other.
 *
 * The length rules are mirrored on the client by src/auth/password.ts, which
 * says so while you type instead of after a round trip. Nothing is shared
 * between the two, so the duplication is deliberate: change one, change the
 * other. The common-password list is server-only and never shipped to the
 * browser.
 *
 * No composition rules and no expiry, following NIST SP 800-63B.
 */

import { randomBytes } from 'node:crypto'
import { readFileSync } from 'node:fs'
import argon2 from 'argon2'
import { z } from 'zod'

export const MIN_PASSWORD = 12
export const MAX_PASSWORD = 128

// The 10,000 most common passwords of 12 to 128 characters, lower-cased, from
// SecLists' Pwdb_top-1000000.txt in its frequency order. A list of the most
// common passwords overall would be nearly all under 12 characters, which the
// length rule already refuses; SecLists' own 10k list has ten entries this
// long and not "password123456". How it was made, and SecLists' MIT notice
// (Copyright (c) 2018 Daniel Miessler), are in 10k-most-common.LICENSE beside it.
//
// Read from beside this file, so `npm run build` copies both into dist/lib.
const COMMON_PASSWORDS = new Set(
  readFileSync(new URL('./10k-most-common.txt', import.meta.url), 'utf8')
    .split('\n')
    .filter(Boolean)
    .map((entry) => entry.toLowerCase()),
)

export type PasswordRule = 'too-short' | 'too-long' | 'common' | 'is-email'

export type PasswordCheck = { ok: true } | { ok: false; rule: PasswordRule; message: string }

/** What the rules need to know about the account the password is for. */
export type PasswordAccount = { email?: string | null }

/**
 * Checks a new password: at sign-up, reset, change, and when adding an email.
 * Never for signing in, where whatever was accepted then is what is checked.
 *
 * Lengths count code points after NFKC, so an emoji is one character and a
 * decomposed "é" is one. The messages are interface copy and never contain the
 * password.
 */
export function checkPasswordRules(password: string, account: PasswordAccount = {}): PasswordCheck {
  const normalized = password.normalize('NFKC')
  const length = [...normalized].length
  if (length < MIN_PASSWORD) {
    return { ok: false, rule: 'too-short', message: `use at least ${MIN_PASSWORD} characters` }
  }
  if (length > MAX_PASSWORD) {
    return { ok: false, rule: 'too-long', message: `keep it to ${MAX_PASSWORD} characters` }
  }
  const folded = normalized.toLowerCase()
  if (COMMON_PASSWORDS.has(folded)) {
    return { ok: false, rule: 'common', message: 'that is one of the most common passwords. pick another' }
  }
  if (account.email && folded === account.email.normalize('NFKC').toLowerCase()) {
    return { ok: false, rule: 'is-email', message: 'a password cannot be your email address' }
  }
  return { ok: true }
}

/**
 * A zod string that must pass checkPasswordRules. A refusal is one issue whose
 * message is the rule's and whose `params.rule` names it. zod 4 leaves the
 * input out of an issue unless a parse asks for `reportInput`, so errorHandler's
 * 400 never carries the password; keep it that way.
 *
 * A field cannot see its siblings, so the email rule applies only when the
 * email is known as the schema is built. For a body that carries the email
 * beside the password, call checkPasswordRules with it after parsing.
 */
export function passwordField(account: PasswordAccount = {}) {
  return z.string().superRefine((password, ctx) => {
    const check = checkPasswordRules(password, account)
    if (!check.ok) ctx.addIssue({ code: 'custom', message: check.message, params: { rule: check.rule } })
  })
}

// OWASP's minimum for Argon2id: 19 MiB, 2 iterations, 1 lane. Each sign-in
// holds that much memory while it hashes, which is why it is the minimum and
// not argon2's own 64 MiB default. Raise these and needsRehash upgrades every
// account at its next sign-in.
const HASH_OPTIONS = { type: argon2.argon2id, memoryCost: 19456, timeCost: 2, parallelism: 1 } as const
const ARGON2_VERSION = 0x13

/** The self-describing encoded string ($argon2id$v=19$m=…,t=…,p=…$salt$hash) to store. */
export function hashPassword(password: string): Promise<string> {
  return argon2.hash(password.normalize('NFKC'), HASH_OPTIONS)
}

/** True when `password` is the one `hash` was made from, whatever parameters made it. */
export function verifyPassword(hash: string, password: string): Promise<boolean> {
  return argon2.verify(hash, password.normalize('NFKC'))
}

/**
 * True when `hash` was made with weaker parameters than the current ones, so a
 * sign-in that just verified it should store a fresh hash. Weaker, not merely
 * different (argon2's own needsRehash): nothing is ever re-hashed downwards.
 */
export function needsRehash(hash: string): boolean {
  const match = /^\$argon2id\$v=(\d+)\$([a-z]=\d+(?:,[a-z]=\d+)*)\$/.exec(hash)
  if (!match) return true
  const params = new Map(match[2].split(',').map((pair) => [pair[0], Number(pair.slice(2))]))
  return (
    Number(match[1]) < ARGON2_VERSION ||
    (params.get('m') ?? 0) < HASH_OPTIONS.memoryCost ||
    (params.get('t') ?? 0) < HASH_OPTIONS.timeCost
  )
}

// A hash of a secret nobody knows, made once with the current parameters as
// the module loads, so checking against it costs exactly what a real check
// costs.
const DUMMY_HASH = hashPassword(randomBytes(32).toString('base64url'))

/**
 * For a sign-in whose address has no account, or an account with no password:
 * does the work of a wrong password and answers false, so that the time taken
 * does not tell anyone which addresses have accounts.
 */
export async function verifyAgainstDummy(password: string): Promise<false> {
  await verifyPassword(await DUMMY_HASH, password)
  return false
}
