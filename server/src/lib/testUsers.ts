/**
 * Loader for `test-users.json` at the repo root - the single place local test
 * users and their seed data are defined. The dev-login route and the seed
 * script both read from here, so no test phone number is written into code.
 *
 * The file lives outside the server package and is deliberately not shipped in
 * the production image, so it is read lazily: importing this module is always
 * safe, calling `loadTestFixtures()` in production is not.
 */

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { z } from 'zod'
import { checkEmailAddress } from './emailAddress.js'
import { checkPasswordRules } from './password.js'
import { phoneSchema, roleSchema } from './validation.js'

// src/lib/ -> repo root, and dist/lib/ -> repo root: same depth either way.
const DEFAULT_FIXTURES_PATH = fileURLToPath(new URL('../../../test-users.json', import.meta.url))

/** `TEST_FIXTURES_PATH` points the loader at a different fixture file. */
function fixturesPath(): string {
  return process.env.TEST_FIXTURES_PATH || DEFAULT_FIXTURES_PATH
}

/** Held as the app stores an address: trimmed and lower-cased. */
const testEmailSchema = z.string().transform((raw, ctx) => {
  const address = checkEmailAddress(raw)
  if (!address.ok) {
    ctx.addIssue({ code: 'custom', message: address.error })
    return z.NEVER
  }
  return address.email
})

const testUserSchema = z.object({
  /** Stable handle used by the seed and `POST /auth/dev-login`. */
  key: z.string().trim().min(1),
  phone: phoneSchema,
  /**
   * Email sign-in on top of the phone, as on an account that added an email.
   * Both or neither, like the email and passwordHash columns. The password is
   * in the clear because this file never leaves a dev machine.
   */
  email: testEmailSchema.optional(),
  password: z.string().optional(),
  /** Stored on the User row. */
  name: z.string().trim().min(1),
  /** Shown on the DEV-only login button. */
  label: z.string().trim().min(1),
})

const testPersonSchema = z.object({
  id: z.string().trim().min(1),
  name: z.string().trim().min(1),
  birth: z.string().default(''),
  death: z.string().default(''),
  notes: z.string().default(''),
  photoUrl: z.string().default(''),
  sex: z.string().default(''),
  x: z.number().finite().default(0),
  y: z.number().finite().default(0),
})

const testEdgeSchema = z.object({
  id: z.string().trim().min(1),
  fromId: z.string().trim().min(1),
  toId: z.string().trim().min(1),
  kind: z.enum(['UNION', 'PARENT', 'SPOUSE']),
  unionKind: z.string().trim().min(1).max(40).optional(),
})

const testTreeSchema = z.object({
  id: z.string().trim().min(1),
  name: z.string().trim().min(1),
  ownerKey: z.string().trim().min(1),
  members: z.array(z.object({ userKey: z.string().trim().min(1), role: roleSchema })).default([]),
  persons: z.array(testPersonSchema).default([]),
  edges: z.array(testEdgeSchema).default([]),
})

const testFixturesSchema = z.object({
  users: z.array(testUserSchema).min(1),
  trees: z.array(testTreeSchema).default([]),
})

export type TestUser = z.infer<typeof testUserSchema>
export type TestTree = z.infer<typeof testTreeSchema>
export type TestFixtures = z.infer<typeof testFixturesSchema>

/**
 * Validates the fixture shape and the cross-references Zod cannot express:
 * duplicate keys/phones/emails would make lookups ambiguous, and a dangling
 * person or user reference would only surface as a foreign-key error mid-seed.
 * A password is held to the sign-up rules, so a test user never has one the
 * app itself would refuse.
 */
export function parseTestFixtures(raw: unknown): TestFixtures {
  const fixtures = testFixturesSchema.parse(raw)

  const userKeys = new Set<string>()
  const phones = new Set<string>()
  const emails = new Set<string>()
  for (const user of fixtures.users) {
    if (userKeys.has(user.key)) throw new Error(`Duplicate test user key "${user.key}"`)
    if (phones.has(user.phone)) throw new Error(`Duplicate test user phone "${user.phone}"`)
    userKeys.add(user.key)
    phones.add(user.phone)

    if ((user.email === undefined) !== (user.password === undefined)) {
      throw new Error(`Test user "${user.key}" needs both an email and a password, or neither`)
    }
    if (user.email !== undefined && user.password !== undefined) {
      if (emails.has(user.email)) throw new Error(`Duplicate test user email "${user.email}"`)
      emails.add(user.email)
      const rules = checkPasswordRules(user.password, { email: user.email })
      if (!rules.ok) throw new Error(`Test user "${user.key}" password: ${rules.message}`)
    }
  }

  const treeIds = new Set<string>()
  for (const tree of fixtures.trees) {
    if (treeIds.has(tree.id)) throw new Error(`Duplicate test tree id "${tree.id}"`)
    treeIds.add(tree.id)

    if (!userKeys.has(tree.ownerKey)) {
      throw new Error(`Test tree "${tree.id}" is owned by unknown user key "${tree.ownerKey}"`)
    }
    for (const member of tree.members) {
      if (!userKeys.has(member.userKey)) {
        throw new Error(`Test tree "${tree.id}" has a member with unknown user key "${member.userKey}"`)
      }
    }

    const personIds = new Set<string>()
    for (const person of tree.persons) {
      if (personIds.has(person.id)) {
        throw new Error(`Test tree "${tree.id}" has duplicate person id "${person.id}"`)
      }
      personIds.add(person.id)
    }
    for (const edge of tree.edges) {
      for (const end of [edge.fromId, edge.toId]) {
        if (!personIds.has(end)) {
          throw new Error(`Test tree "${tree.id}" edge "${edge.id}" references unknown person "${end}"`)
        }
      }
    }
  }

  return fixtures
}

let cached: { path: string; fixtures: TestFixtures } | null = null

/** Reads and validates the fixture file, caching per resolved path. */
export function loadTestFixtures(): TestFixtures {
  const path = fixturesPath()
  if (cached?.path !== path) {
    let raw: string
    try {
      raw = readFileSync(path, 'utf8')
    } catch (cause) {
      throw new Error(`Could not read test fixtures at ${path}`, { cause })
    }
    cached = { path, fixtures: parseTestFixtures(JSON.parse(raw)) }
  }
  return cached.fixtures
}

/**
 * Like `loadTestFixtures`, but returns null instead of throwing when the file
 * isn't there. Defence in depth for the dev-login route: the fixture file is
 * deliberately not copied into the server image, so a deployment that somehow
 * reaches that route finds no test users to sign in as rather than a 500 - it
 * does not have to rely on NODE_ENV being set correctly. A malformed file
 * still throws, because that is a mistake worth hearing about.
 */
export function tryLoadTestFixtures(): TestFixtures | null {
  try {
    return loadTestFixtures()
  } catch (err) {
    if (err instanceof Error && err.message.startsWith('Could not read test fixtures')) return null
    throw err
  }
}

export function findTestUserByPhone(phone: string): TestUser | undefined {
  return tryLoadTestFixtures()?.users.find((u) => u.phone === phone)
}

export function findTestUserByKey(key: string): TestUser | undefined {
  return tryLoadTestFixtures()?.users.find((u) => u.key === key)
}
