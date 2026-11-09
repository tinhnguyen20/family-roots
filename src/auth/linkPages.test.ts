/**
 * The confirm and reset pages an emailed link opens: which page the link
 * opens, reading it only once, where the confirm page sends someone next, and
 * what each server answer turns into.
 *
 * No React, no network: the pages' decisions are pure, so the edge cases live
 * here rather than in the browser suite.
 *
 * Usage: npm test
 */

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { takeLinkFromFragment } from './linkFragment'
import { confirmPageNext, linkPageFailure, newConfirmLinkHow, readOnce, startRoute } from './linkPages'

// ── opening the app on a link ─────────────────────────────────────

test('a confirmation link opens the confirm page, a reset link the reset page, anything else the landing', () => {
  assert.equal(startRoute({ kind: 'confirm', token: 'abc' }), 'confirm')
  assert.equal(startRoute({ kind: 'reset', token: 'abc' }), 'reset')
  assert.equal(startRoute(null), 'landing')
})

test('the link is read once: a second look, as strict mode takes, still sees it after the address bar is cleared', () => {
  const replaced: string[] = []
  const browser = {
    location: { pathname: '/', search: '', hash: '#confirm=abc123' },
    history: {
      state: null,
      replaceState(_data: unknown, _unused: string, next?: string | URL | null) {
        replaced.push(String(next))
        browser.location.hash = ''
      },
    },
  }
  const linkAtStart = readOnce(() => takeLinkFromFragment(browser))

  assert.deepEqual(linkAtStart(), { kind: 'confirm', token: 'abc123' })
  assert.deepEqual(linkAtStart(), { kind: 'confirm', token: 'abc123' })
  assert.deepEqual(replaced, ['/'], 'the address bar is cleared once')
})

test('no link at start stays no link, without looking again', () => {
  let looks = 0
  const linkAtStart = readOnce(() => {
    looks++
    return null
  })
  assert.equal(linkAtStart(), null)
  assert.equal(linkAtStart(), null)
  assert.equal(looks, 1)
})

// ── where the confirm page sends someone ──────────────────────────

test('signed in on this device, the confirm page offers their trees; signed out, it offers sign in', () => {
  assert.equal(confirmPageNext('authenticated'), 'trees')
  assert.equal(confirmPageNext('unauthenticated'), 'sign-in')
})

test('while the session is still being looked for, the confirm page offers nothing yet', () => {
  // Offering "sign in" to someone about to turn out signed in would send them
  // round a loop; offering their trees to someone signed out would bounce.
  assert.equal(confirmPageNext('loading'), null)
})

test('a spent confirmation link says where a new one comes from: "send it again" on the trees page', () => {
  assert.equal(newConfirmLinkHow('trees'), 'press “send it again” on your trees page for a new one')
  assert.equal(newConfirmLinkHow('sign-in'), 'sign in, then press “send it again” on your trees page for a new one')
  // Not yet known: the longer way is right either way.
  assert.equal(newConfirmLinkHow(null), newConfirmLinkHow('sign-in'))
})

// ── what the server answered ──────────────────────────────────────

// What apiFetch throws: an ApiError carries the status and the body's `error`.
const answer = (status: number, error: string) => Object.assign(new Error(error), { status })

const BAD_LINK = 'this link has expired or was already used'

test('an old or used link is told apart, so the page can say how to get a new one', () => {
  assert.deepEqual(linkPageFailure(answer(400, BAD_LINK)), { message: BAD_LINK, badLink: true })
})

test('a refused new password names the rule it broke, and the link is still good', () => {
  // Both refusals are 400 { error }; only the words tell them apart.
  const rule = 'that password is too common. choose another'
  assert.deepEqual(linkPageFailure(answer(400, rule)), { message: rule, badLink: false })
})

test('a server fault, no connection or email switched off gets a plain line, and the link may still be good', () => {
  const plain = { message: "that didn't go through. try again in a moment", badLink: false }
  assert.deepEqual(linkPageFailure(answer(500, 'Internal server error')), plain)
  assert.deepEqual(linkPageFailure(answer(404, 'Not found')), plain)
  assert.deepEqual(linkPageFailure(new TypeError('Failed to fetch')), plain)
  assert.deepEqual(linkPageFailure(null), plain)
})

test('the limit on link presses says its own thing', () => {
  const limited = 'too many tries from here. wait a few minutes and try again'
  assert.deepEqual(linkPageFailure(answer(429, limited)), { message: limited, badLink: false })
})
