/**
 * Password module tests.
 *
 * No server, no database, no network: the rules are pure over the bundled
 * common-password list, and hashing is argon2 in-process.
 *
 * Usage: npm test
 */

import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { Request, Response } from 'express'
import { z } from 'zod'
import {
  checkPasswordRules,
  hashPassword,
  needsRehash,
  passwordField,
  verifyAgainstDummy,
  verifyPassword,
  type PasswordAccount,
} from '../src/lib/password.js'
import { errorHandler } from '../src/middleware/errorHandler.js'

/** The rule a password breaks, or 'ok'. */
function ruleOf(password: string, account?: PasswordAccount): string {
  const check = checkPasswordRules(password, account)
  return check.ok ? 'ok' : check.rule
}

// ── length ────────────────────────────────────────────────────────

test('a password needs at least 12 characters', () => {
  assert.equal(ruleOf('hollow oak1'), 'too-short')
  assert.equal(ruleOf('hollow oak 1'), 'ok')
})

test('a password may be at most 128 characters', () => {
  assert.equal(ruleOf('k'.repeat(128)), 'ok')
  assert.equal(ruleOf('k'.repeat(129)), 'too-long')
})

test('length counts characters, not UTF-16 units', () => {
  // A tree is one character and two UTF-16 units: counting .length would call
  // 11 of them 22 and let them through, and refuse 128 of them as 256.
  const tree = '\u{1F333}'
  assert.equal(ruleOf(tree.repeat(11)), 'too-short')
  assert.equal(ruleOf(tree.repeat(12)), 'ok')
  assert.equal(ruleOf(tree.repeat(128)), 'ok')
  assert.equal(ruleOf(tree.repeat(129)), 'too-long')
})

test('length is counted after NFKC, which can shorten a decomposed string', () => {
  // "e" + combining acute is two code points as typed and one "é" after NFKC,
  // so twelve as typed is eleven as checked (and as hashed).
  const decomposed = 'e\u0301tude-oak-1'
  assert.equal([...decomposed].length, 12)
  assert.equal(ruleOf(decomposed), 'too-short')
})

// ── common passwords ──────────────────────────────────────────────

test('a common password long enough to pass the length rule is still refused', () => {
  // Story 7's own example. The list holds only passwords of 12 or more
  // characters, because a shorter one is already refused for its length.
  assert.equal(ruleOf('password123456'), 'common')
})

test('a password on the common list is refused whatever its case', () => {
  for (const password of ['Password123456', 'PASSWORD123456', 'pAsSwOrD123456', 'UnBelievABLE']) {
    assert.equal(ruleOf(password), 'common', password)
  }
})

test('the common list is checked against the NFKC form', () => {
  // Full-width letters are what a CJK keyboard types; NFKC folds them to ASCII.
  assert.equal(ruleOf('ｐａｓｓｗｏｒｄ１２３４５６'), 'common')
})

test('a long passphrase nobody has used before passes', () => {
  assert.equal(ruleOf('grandma kept bees behind the house in hue'), 'ok')
})

// ── the account's email ───────────────────────────────────────────

test("a password that is the account's email is refused whatever its case", () => {
  assert.equal(ruleOf('Ba.Noi@Example.com', { email: 'ba.noi@example.com' }), 'is-email')
  // Without an email (a phone account adding one has none yet) it is just a password.
  assert.equal(ruleOf('Ba.Noi@Example.com'), 'ok')
  assert.equal(ruleOf('Ba.Noi@Example.com', { email: 'ong.noi@example.com' }), 'ok')
})

// ── the zod field and what a refusal sends ────────────────────────

type SentIssue = { path: string[]; message: string; params?: { rule?: string } }

/** What errorHandler would send for `err`, without an HTTP server. */
function responseFor(err: unknown): { status: number; body: { issues: SentIssue[] } } {
  const sent = { status: 0, body: { issues: [] as SentIssue[] } }
  const res = {
    status(code: number) {
      sent.status = code
      return this
    },
    json(body: { issues: SentIssue[] }) {
      sent.body = body
      return this
    },
  }
  errorHandler(err, {} as Request, res as unknown as Response, () => {})
  return sent
}

test('a refused password field names the rule and never sends the value back', () => {
  const email = 'ba.noi@example.com'
  const refusals = [
    { password: 'q7zv-oak', rule: 'too-short' },
    { password: 'q7zv-oak-'.repeat(15), rule: 'too-long' },
    { password: 'Password123456', rule: 'common' },
    { password: 'BA.NOI@example.com', rule: 'is-email' },
  ]
  for (const { password, rule } of refusals) {
    const parsed = z.object({ password: passwordField({ email }) }).safeParse({ password })
    assert.equal(parsed.success, false, rule)
    const { status, body } = responseFor(parsed.error)
    assert.equal(status, 400, rule)
    const [issue] = body.issues
    assert.deepEqual(issue.path, ['password'], rule)
    assert.equal(issue.params?.rule, rule)
    const check = checkPasswordRules(password, { email })
    assert.equal(issue.message, check.ok ? undefined : check.message, rule)
    const sentText = JSON.stringify(body).toLowerCase()
    assert.ok(!sentText.includes(password.toLowerCase()), `${rule}: the response contains the password`)
    assert.ok(!sentText.includes('q7zv'), `${rule}: the response contains part of the password`)
  }
})

test('a password field passes a good password through unchanged', () => {
  assert.equal(passwordField().parse('hollow oak 1'), 'hollow oak 1')
})

// ── hashing ───────────────────────────────────────────────────────

test('a hash verifies its own password and no other', async () => {
  const hash = await hashPassword('hollow oak 1')
  assert.equal(await verifyPassword(hash, 'hollow oak 1'), true)
  assert.equal(await verifyPassword(hash, 'hollow oak 2'), false)
})

test("the stored hash is argon2id's encoded string, at least at OWASP's minimum", async () => {
  // OWASP: 19 MiB of memory, 2 iterations, 1 lane. The parameters travel in the
  // string, which is what lets them be raised later without losing old hashes.
  const hash = await hashPassword('hollow oak 1')
  // PHC format: $argon2id$v=19$<params, in any order>$<salt>$<hash>.
  const match = /^\$argon2id\$v=19\$([a-z]=\d+(?:,[a-z]=\d+)*)\$[A-Za-z0-9+/]+\$[A-Za-z0-9+/]+$/.exec(hash)
  assert.ok(match, hash)
  const params = Object.fromEntries(match[1].split(',').map((pair) => [pair[0], Number(pair.slice(2))]))
  assert.ok(params.m >= 19456, `m=${params.m}`)
  assert.ok(params.t >= 2, `t=${params.t}`)
  assert.equal(params.p, 1)
  assert.ok(!hash.includes('hollow'))
})

test('two hashes of one password differ, because each is salted', async () => {
  assert.notEqual(await hashPassword('hollow oak 1'), await hashPassword('hollow oak 1'))
})

test('what is hashed is the NFKC form, so either spelling of "é" verifies', async () => {
  const hash = await hashPassword('e\u0301tude in oak')
  assert.equal(await verifyPassword(hash, '\u00e9tude in oak'), true)
})

// Hashes of 'hollow oak 1' made with other parameters, as an older (or a
// later) deployment would have stored them.
const WEAKER_MEMORY = '$argon2id$v=19$m=4096,p=1,t=1$OtFFwznctEqB+CgH7QswEA$VrxO48QHTFyJ8x/DXybxGZEorZf1nnkVO5jG41PoFok'
const WEAKER_TIME = '$argon2id$v=19$m=19456,p=1,t=1$2MqzjR55uKspldDA7MO9tw$xrWskbC1dylF6FgRz05prkdbgCR5Bl/WMbaNifRnMGw'
const STRONGER = '$argon2id$v=19$m=65536,p=1,t=3$OTn4ij3Bf0AteXbptHxvgw$mZgueJHyOS9PHiDb4/REbA13nYL+qHCFoidqSKg3sZA'

test('a hash made with weaker parameters still verifies, and needs re-hashing', async () => {
  for (const hash of [WEAKER_MEMORY, WEAKER_TIME]) {
    assert.equal(await verifyPassword(hash, 'hollow oak 1'), true, hash)
    assert.equal(needsRehash(hash), true, hash)
  }
})

test('a hash made now, or with stronger parameters, does not need re-hashing', async () => {
  assert.equal(needsRehash(await hashPassword('hollow oak 1')), false)
  // "Below the current ones", not "different": nothing is ever re-hashed weaker.
  assert.equal(needsRehash(STRONGER), false)
})

// ── an address with no account ────────────────────────────────────

/** The fastest of three runs, which is the one least disturbed by the machine. */
async function fastest(run: () => Promise<unknown>): Promise<number> {
  let best = Infinity
  for (let i = 0; i < 3; i++) {
    const start = performance.now()
    await run()
    best = Math.min(best, performance.now() - start)
  }
  return best
}

test('the dummy check answers false and costs what a real verify costs', async () => {
  for (const password of ['hollow oak 1', '', 'incorrect email or password']) {
    assert.equal(await verifyAgainstDummy(password), false, password)
  }
  // Story 37: a miss on the address must not answer faster than a wrong
  // password. The bound is loose on purpose; a check that skipped argon2 would
  // be a hundred times faster, not a quarter.
  const hash = await hashPassword('hollow oak 1')
  const real = await fastest(() => verifyPassword(hash, 'hollow oak 2'))
  const dummy = await fastest(() => verifyAgainstDummy('hollow oak 2'))
  assert.ok(dummy >= real / 4, `dummy ${dummy.toFixed(1)}ms against real ${real.toFixed(1)}ms`)
})
