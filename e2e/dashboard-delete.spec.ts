/**
 * The dashboard's tree list: scrolling it, and deleting a tree from it.
 *
 * Every /api route this spec touches is mocked, so it creates no tree, opens no
 * tree, and reaches neither the dev server's database nor the live Yjs rooms —
 * the trees below exist only inside the browser under test. That is deliberate:
 * see CLAUDE.md. The deletes asserted here are assertions about the request the
 * app *would* send, captured at the network boundary.
 *
 * Usage: npx playwright test e2e/dashboard-delete.spec.ts
 */

import { test, expect, type Page } from '@playwright/test'
import fixtures from '../test-users.json' with { type: 'json' }

const [PRIMARY] = fixtures.users

// Same shape as auth.spec.ts: an exp ~1h out, close enough that the app's
// proactive refresh timer stays inside setTimeout's 32-bit ceiling.
const FAKE_TOKEN =
  'eyJhbGciOiJIUzI1NiJ9.' +
  Buffer.from(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + 3600 })).toString('base64url') +
  '.fake-sig'

interface FakeTree {
  id: string
  name: string
  role: 'OWNER' | 'ADMIN' | 'EDITOR' | 'VIEWER'
}

const OWNED: FakeTree = { id: 't-owned', name: 'Hoang Family Tree', role: 'OWNER' }
const SHARED: FakeTree = { id: 't-shared', name: 'Tran Family Tree', role: 'EDITOR' }

/**
 * Every DELETE the page got as far as sending, newest last: a tree's id for a
 * deleted tree, `leave <treeId>` for leaving one.
 */
type DeleteLog = string[]

/**
 * Signs in through the dev-login button with the whole API mocked out.
 *
 * `onDelete` decides what the server says back to `DELETE /trees/:id`; the
 * default is the 204 a real one sends. `'hang'` never answers at all, which is
 * what a dropped connection looks like to a `fetch` with no timeout.
 */
async function signInWith(
  page: Page,
  trees: FakeTree[],
  onDelete: { status: number | 'hang'; body?: unknown } = { status: 204 },
): Promise<DeleteLog> {
  const deleted: DeleteLog = []

  await page.route('**/api/auth/methods', (route) =>
    route.fulfill({ status: 200, json: { phone: true, email: false } }),
  )
  await page.route('**/api/auth/refresh', (route) =>
    route.fulfill({ status: 401, json: { error: 'No refresh token' } }),
  )
  await page.route('**/api/auth/dev-login', (route) =>
    route.fulfill({
      status: 200,
      json: {
        accessToken: FAKE_TOKEN,
        user: { id: 'user-1', phone: PRIMARY.phone, name: PRIMARY.name, email: null, emailConfirmed: false, confirmBy: null },
      },
    }),
  )
  await page.route('**/api/trees', (route) =>
    route.fulfill({
      status: 200,
      json: { trees: trees.map((t) => ({ ...t, updatedAt: '2026-01-01T00:00:00.000Z' })) },
    }),
  )
  // Anything under /trees/<id>. Only DELETE is expected; a GET here would mean
  // the page navigated into a tree, which several of these tests assert it did
  // not, so it is answered with a failure rather than a tree.
  await page.route('**/api/trees/*', (route) => {
    if (route.request().method() !== 'DELETE') {
      return route.fulfill({ status: 500, json: { error: 'this spec opens no trees' } })
    }
    deleted.push(route.request().url().split('/').pop()!)
    if (onDelete.status === 'hang') return // never answered, on purpose
    return onDelete.status === 204
      ? route.fulfill({ status: 204, body: '' })
      : route.fulfill({ status: onDelete.status, json: onDelete.body ?? { error: 'nope' } })
  })

  // Leaving a tree: this person's own membership, DELETE /trees/:id/members/:userId.
  await page.route('**/api/trees/*/members/*', (route) => {
    if (route.request().method() !== 'DELETE') return route.fulfill({ status: 500, json: { error: 'not mocked' } })
    deleted.push(`leave ${route.request().url().split('/').at(-3)}`)
    return route.fulfill({ status: 204, body: '' })
  })

  await page.goto('/')
  await page.getByText('Sign in to a tree').click()
  await page.getByTestId(`dev-login-btn-${PRIMARY.key}`).click()
  await expect(page.getByText('Your family trees')).toBeVisible()

  return deleted
}

const row = (page: Page, tree: FakeTree) => page.getByTestId(`tree-row-${tree.id}`)
const deleteButton = (page: Page) => page.getByTestId('delete-tree-btn')

/**
 * Asserts that no delete has gone out — and keeps asserting it for a moment.
 *
 * A negative cannot be read off the log the instant a click returns: a DELETE
 * the page had already issued would still be in flight to the route handler,
 * and the assertion would pass on a regression that does delete the tree. So
 * the log is watched for a window instead of sampled once.
 */
async function expectNothingDeleted(page: Page, deleted: DeleteLog) {
  const until = Date.now() + 600
  while (Date.now() < until) {
    expect(deleted).toEqual([])
    await page.waitForTimeout(100)
  }
  expect(deleted).toEqual([])
}

// ── the delete journey ────────────────────────────────────────────

test.describe('deleting a tree', () => {

  test('the second press asks for the name, and the wrong name will not delete', async ({ page }) => {
    const deleted = await signInWith(page, [OWNED, SHARED])

    await deleteButton(page).click()
    await row(page, OWNED).click()
    await deleteButton(page).click()

    await expect(page.getByTestId('delete-confirm')).toContainText(`Delete “${OWNED.name}”?`)

    // Empty, then close but wrong. Neither may get a request out — and the
    // button says so as well as behaving so, which is what a keyboard or a
    // screen reader goes on. Forced past that, the handler still refuses: the
    // guard is in `confirmDelete`, not only in how the button is painted.
    const confirm = page.getByTestId('delete-confirm-btn')
    await expect(confirm).toHaveAttribute('aria-disabled', 'true')
    await confirm.click({ force: true })

    await page.getByTestId('delete-confirm-input').fill('Hoang Family')
    await expect(confirm).toHaveAttribute('aria-disabled', 'true')
    await confirm.click({ force: true })

    await expect(page.getByTestId('delete-confirm')).toBeVisible()
    await expectNothingDeleted(page, deleted)
  })

  test('typing the name exactly deletes the tree and drops it off the list', async ({ page }) => {
    const deleted = await signInWith(page, [OWNED, SHARED])

    await deleteButton(page).click()
    await row(page, OWNED).click()
    await deleteButton(page).click()
    await page.getByTestId('delete-confirm-input').fill(OWNED.name)
    await page.getByTestId('delete-confirm-btn').click()

    await expect(row(page, OWNED)).toBeHidden()
    await expect(row(page, SHARED)).toBeVisible()
    await expect(page.getByTestId('delete-confirm')).toBeHidden()
    expect(deleted).toEqual([OWNED.id])
  })

  test('a tree still opens normally when the picker is not armed', async ({ page }) => {
    await signInWith(page, [OWNED, SHARED])

    await row(page, OWNED).click()
    // The mocked GET /trees/:id fails, so the editor cannot render a tree — but
    // leaving the dashboard at all is the behaviour under test here.
    await expect(page.getByText('Your family trees')).toBeHidden()
  })
})

test('leaving: Leave sits beside Delete, the owner cannot pick their own tree, and only the chosen tree is left', async ({ page }) => {
  const deleted = await signInWith(page, [OWNED, SHARED])
  const leave = page.getByTestId('leave-tree-btn')

  // On one row with Delete.
  const [leaveBox, deleteBox] = [await leave.boundingBox(), await deleteButton(page).boundingBox()]
  expect(Math.abs(leaveBox!.y - deleteBox!.y)).toBeLessThan(2)

  await leave.click()
  await expect(deleteButton(page)).toBeHidden()
  await expect(row(page, OWNED)).toContainText('its owner cannot leave it')
  await row(page, OWNED).click()
  await expect(leave).toHaveAttribute('aria-disabled', 'true')
  await leave.click({ force: true })
  await expectNothingDeleted(page, deleted)

  await row(page, SHARED).click()
  await expect(page.getByTestId('leave-hint')).toContainText(`leave “${SHARED.name}”`)
  await leave.click()

  await expect(row(page, SHARED)).toBeHidden()
  await expect(row(page, OWNED)).toBeVisible()
  expect(deleted).toEqual([`leave ${SHARED.id}`])
})
