/**
 * Taking a confirmation or reset link's token out of the address bar.
 *
 * Pure but for the location and history it is handed, which the tests supply,
 * the same seam ../family-tree/guidesVisibility.test.ts uses for Storage.
 *
 * Usage: npm test
 */

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { takeLinkFromFragment } from './linkFragment'

/**
 * An address bar at `url` (path, query and fragment), and the history entry it
 * shows. `replaced` lists every URL handed to replaceState, in order.
 */
function fakeBrowser(url: string, state: unknown = null) {
  const parsed = new URL(url, 'https://family.example')
  const replaced: string[] = []
  const location = { pathname: parsed.pathname, search: parsed.search, hash: parsed.hash }
  const history = {
    state,
    replaceState(_data: unknown, _unused: string, next?: string | URL | null) {
      replaced.push(String(next))
    },
  }
  return { location, history, replaced }
}

// ── reading a link ────────────────────────────────────────────────

test('a confirmation link gives its token', () => {
  const browser = fakeBrowser('/#confirm=Zm9vYmFy-_09')
  assert.deepEqual(takeLinkFromFragment(browser), { kind: 'confirm', token: 'Zm9vYmFy-_09' })
})

test('a reset link gives its token', () => {
  const browser = fakeBrowser('/#reset=abc123')
  assert.deepEqual(takeLinkFromFragment(browser), { kind: 'reset', token: 'abc123' })
})

// ── not a link ────────────────────────────────────────────────────

test('an address with no fragment, or one that is not a link, gives nothing and is left alone', () => {
  const notLinks = [
    '/',
    '/?join=inv-42',
    '/#',
    '/#confirm',
    '/#reset',
    '/#Confirm=abc123',
    '/#confirmation=abc123',
    '/#resetting=abc123',
    '/#join=abc123',
    '/#section-2',
  ]
  for (const url of notLinks) {
    const browser = fakeBrowser(url)
    assert.equal(takeLinkFromFragment(browser), null, `${url} is not a link`)
    assert.deepEqual(browser.replaced, [], `${url} should be left in the address bar`)
  }
})

test('a link with its token missing gives nothing, but is still cleared away', () => {
  for (const url of ['/#confirm=', '/?join=inv-42#reset=']) {
    const browser = fakeBrowser(url)
    assert.equal(takeLinkFromFragment(browser), null, `${url} has no token`)
    assert.equal(browser.replaced.length, 1, `${url} should be cleared`)
    assert.ok(!browser.replaced[0].includes('#'))
  }
})

// ── clearing the address bar ──────────────────────────────────────

test('taking a link replaces the history entry with the same address minus the fragment', () => {
  const browser = fakeBrowser('/#reset=abc123')
  takeLinkFromFragment(browser)
  assert.deepEqual(browser.replaced, ['/'])
})

test('the path and the query survive, so an invite waiting in ?join= is not lost', () => {
  const browser = fakeBrowser('/trees/x?join=inv-42&lang=vi#confirm=abc123')
  takeLinkFromFragment(browser)
  assert.deepEqual(browser.replaced, ['/trees/x?join=inv-42&lang=vi'])
})

test('the history entry keeps the state it had', () => {
  const state = { scroll: 3 }
  let kept: unknown
  const browser = fakeBrowser('/#confirm=abc123', state)
  takeLinkFromFragment({
    location: browser.location,
    history: { state, replaceState: (data) => void (kept = data) },
  })
  assert.equal(kept, state)
})
