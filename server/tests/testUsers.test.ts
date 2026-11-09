/**
 * Test-fixture loader tests.
 *
 * No server, no database: parseTestFixtures is pure, and loadTestFixtures
 * reads the real test-users.json at the repo root so a malformed or
 * internally inconsistent fixture file fails here rather than at seed time.
 *
 * Usage: npm test
 */

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  findTestUserByKey,
  findTestUserByPhone,
  loadTestFixtures,
  parseTestFixtures,
  tryLoadTestFixtures,
} from '../src/lib/testUsers.js'
import { phoneSchema } from '../src/lib/validation.js'

const MINIMAL = {
  users: [{ key: 'a', phone: '+15550000000', label: 'A', name: 'A' }],
  trees: [],
}

// ── parseTestFixtures ─────────────────────────────────────────────

test('parseTestFixtures accepts a minimal fixture', () => {
  const fixtures = parseTestFixtures(MINIMAL)
  assert.equal(fixtures.users.length, 1)
  assert.deepEqual(fixtures.trees, [])
})

test('parseTestFixtures rejects a non-E.164 phone', () => {
  const bad = { ...MINIMAL, users: [{ ...MINIMAL.users[0], phone: '5550000000' }] }
  assert.throws(() => parseTestFixtures(bad), /E.164/)
})

test('parseTestFixtures rejects duplicate user keys', () => {
  const bad = { users: [MINIMAL.users[0], { ...MINIMAL.users[0], phone: '+15550000009' }], trees: [] }
  assert.throws(() => parseTestFixtures(bad), /Duplicate test user key/)
})

test('parseTestFixtures rejects duplicate phones', () => {
  const bad = { users: [MINIMAL.users[0], { ...MINIMAL.users[0], key: 'b' }], trees: [] }
  assert.throws(() => parseTestFixtures(bad), /Duplicate test user phone/)
})

const WITH_EMAIL = { ...MINIMAL.users[0], email: ' Dev@Example.com ', password: 'family-roots-dev' }

test('parseTestFixtures stores a test user email as the app does: trimmed and lower-cased', () => {
  const fixtures = parseTestFixtures({ users: [WITH_EMAIL], trees: [] })
  assert.equal(fixtures.users[0].email, 'dev@example.com')
  assert.equal(fixtures.users[0].password, 'family-roots-dev')
})

test('parseTestFixtures rejects an email without a password, and the reverse', () => {
  const { password: _password, ...emailOnly } = WITH_EMAIL
  const { email: _email, ...passwordOnly } = WITH_EMAIL
  assert.throws(() => parseTestFixtures({ users: [emailOnly], trees: [] }), /both an email and a password/)
  assert.throws(() => parseTestFixtures({ users: [passwordOnly], trees: [] }), /both an email and a password/)
})

test('parseTestFixtures rejects a malformed email', () => {
  const bad = { users: [{ ...WITH_EMAIL, email: 'dev-at-example' }], trees: [] }
  assert.throws(() => parseTestFixtures(bad), /doesn't look like an email address/)
})

test('parseTestFixtures rejects a password the sign-up rules would refuse', () => {
  const bad = { users: [{ ...WITH_EMAIL, password: 'short' }], trees: [] }
  assert.throws(() => parseTestFixtures(bad), /Test user "a" password: use at least 12 characters/)
})

test('parseTestFixtures rejects duplicate emails, however they are cased', () => {
  const bad = {
    users: [WITH_EMAIL, { ...WITH_EMAIL, key: 'b', phone: '+15550000009', email: 'dev@example.com' }],
    trees: [],
  }
  assert.throws(() => parseTestFixtures(bad), /Duplicate test user email "dev@example.com"/)
})

test('parseTestFixtures rejects a tree owned by an unknown user key', () => {
  const bad = {
    ...MINIMAL,
    trees: [{ id: 't1', name: 'T', ownerKey: 'ghost', members: [], persons: [], edges: [] }],
  }
  assert.throws(() => parseTestFixtures(bad), /unknown user key "ghost"/)
})

test('parseTestFixtures rejects a member referencing an unknown user key', () => {
  const bad = {
    ...MINIMAL,
    trees: [
      {
        id: 't1',
        name: 'T',
        ownerKey: 'a',
        members: [{ userKey: 'ghost', role: 'EDITOR' }],
        persons: [],
        edges: [],
      },
    ],
  }
  assert.throws(() => parseTestFixtures(bad), /unknown user key "ghost"/)
})

test('parseTestFixtures rejects an edge referencing an unknown person', () => {
  const bad = {
    ...MINIMAL,
    trees: [
      {
        id: 't1',
        name: 'T',
        ownerKey: 'a',
        members: [],
        persons: [{ id: 'p1', name: 'P1' }],
        edges: [{ id: 'e1', fromId: 'p1', toId: 'ghost', kind: 'SPOUSE' }],
      },
    ],
  }
  assert.throws(() => parseTestFixtures(bad), /unknown person "ghost"/)
})

test('parseTestFixtures defaults optional person fields', () => {
  const fixtures = parseTestFixtures({
    ...MINIMAL,
    trees: [
      { id: 't1', name: 'T', ownerKey: 'a', members: [], persons: [{ id: 'p1', name: 'P1' }], edges: [] },
    ],
  })
  assert.deepEqual(fixtures.trees[0].persons[0], {
    id: 'p1',
    name: 'P1',
    birth: '',
    death: '',
    notes: '',
    photoUrl: '',
    sex: '',
    x: 0,
    y: 0,
  })
})

// ── the real fixture file ─────────────────────────────────────────

test('the repo fixture file parses', () => {
  const fixtures = loadTestFixtures()
  assert.ok(fixtures.users.length >= 2, 'need at least two test users to exercise collaboration')
  for (const user of fixtures.users) {
    assert.doesNotThrow(() => phoneSchema.parse(user.phone), `${user.key} has a valid phone`)
    assert.ok(user.email && user.password, `${user.key} can sign in by email as well`)
  }
})

test('the repo fixture file has a tree shared by two different users', () => {
  const { trees } = loadTestFixtures()
  const shared = trees.find((t) => new Set(t.members.map((m) => m.userKey)).size >= 2)
  assert.ok(shared, 'need a tree with two members to exercise collaboration')
  assert.ok(
    shared.members.some((m) => m.userKey === shared.ownerKey && m.role === 'ADMIN'),
    'the owner should be an ADMIN member of their own tree',
  )
})

test('loadTestFixtures caches, returning the same object', () => {
  assert.equal(loadTestFixtures(), loadTestFixtures())
})

// ── lookups ───────────────────────────────────────────────────────

test('findTestUserByPhone finds a seeded user and misses anything else', () => {
  const [first] = loadTestFixtures().users
  assert.equal(findTestUserByPhone(first.phone)?.key, first.key)
  assert.equal(findTestUserByPhone('+15559999999'), undefined)
})

test('findTestUserByKey finds a seeded user and misses anything else', () => {
  const [first] = loadTestFixtures().users
  assert.equal(findTestUserByKey(first.key)?.phone, first.phone)
  assert.equal(findTestUserByKey('nope'), undefined)
})

test('tryLoadTestFixtures returns the fixtures when the file is readable', () => {
  assert.equal(tryLoadTestFixtures(), loadTestFixtures())
})

function withFixturesPath(path: string, body: () => void) {
  const previous = process.env.TEST_FIXTURES_PATH
  process.env.TEST_FIXTURES_PATH = path
  try {
    body()
  } finally {
    if (previous === undefined) delete process.env.TEST_FIXTURES_PATH
    else process.env.TEST_FIXTURES_PATH = previous
  }
}

test('lookups are undefined rather than throwing when the fixture file is missing', () => {
  // The fixture file is not shipped in the server image, so the dev-login
  // route must degrade to "no such test user" instead of a 500.
  withFixturesPath('/nonexistent/test-users.json', () => {
    assert.equal(tryLoadTestFixtures(), null)
    assert.equal(findTestUserByKey('primary'), undefined)
    assert.equal(findTestUserByPhone('+15550000000'), undefined)
    assert.throws(() => loadTestFixtures(), /Could not read test fixtures/)
  })

  // The cache is keyed by path, so the real file is reachable again.
  assert.ok(loadTestFixtures().users.length >= 2)
})

test('a malformed fixture file still throws rather than silently vanishing', () => {
  const malformed = join(tmpdir(), `bad-fixtures-${process.pid}.json`)
  writeFileSync(malformed, JSON.stringify({ users: [] }))
  try {
    withFixturesPath(malformed, () => {
      assert.throws(() => tryLoadTestFixtures())
    })
  } finally {
    rmSync(malformed, { force: true })
  }
})
