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
  role: 'ADMIN' | 'EDITOR' | 'VIEWER'
}

const OWNED: FakeTree = { id: 't-owned', name: 'Hoang Family Tree', role: 'ADMIN' }
const SHARED: FakeTree = { id: 't-shared', name: 'Tran Family Tree', role: 'EDITOR' }

/** Every DELETE the page got as far as sending, newest last. */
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

  await page.route('**/api/auth/refresh', (route) =>
    route.fulfill({ status: 401, json: { error: 'No refresh token' } }),
  )
  await page.route('**/api/auth/dev-login', (route) =>
    route.fulfill({
      status: 200,
      json: {
        accessToken: FAKE_TOKEN,
        user: { id: 'user-1', phone: PRIMARY.phone, name: PRIMARY.name },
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

  await page.goto('/')
  await page.getByText('Log in to a tree').click()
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

// ── scrolling ─────────────────────────────────────────────────────

test.describe('a list longer than the card', () => {
  const MANY: FakeTree[] = Array.from({ length: 14 }, (_, i) => ({
    id: `t-${i}`,
    name: `Family Tree ${i}`,
    role: 'ADMIN',
  }))

  test('scrolls instead of running off the card', async ({ page }) => {
    await signInWith(page, MANY)

    const list = page.getByTestId('tree-list')
    const { scrollHeight, clientHeight } = await list.evaluate((el) => ({
      scrollHeight: el.scrollHeight,
      clientHeight: el.clientHeight,
    }))
    expect(scrollHeight).toBeGreaterThan(clientHeight)

    // And the far end of it is reachable, which is the actual complaint: the
    // last tree can be scrolled to and clicked.
    await row(page, MANY[MANY.length - 1]).scrollIntoViewIfNeeded()
    await expect(row(page, MANY[MANY.length - 1])).toBeInViewport()
  })

  test('keeps the buttons under it on screen', async ({ page }) => {
    await signInWith(page, MANY)

    // The whole point of scrolling the list rather than the card: 14 trees must
    // not push "new family tree" past the bottom of the window.
    await expect(page.getByText('＋ New family tree')).toBeInViewport()
    await expect(deleteButton(page)).toBeInViewport()
  })
})

// ── the delete journey ────────────────────────────────────────────

test.describe('deleting a tree', () => {
  test('one press arms the picker and does not delete anything', async ({ page }) => {
    const deleted = await signInWith(page, [OWNED, SHARED])

    await expect(page.getByTestId('delete-hint')).toBeHidden()
    await deleteButton(page).click()

    await expect(page.getByTestId('delete-hint')).toHaveText('pick the tree you want to delete')
    await expect(page.getByTestId('delete-confirm')).toBeHidden()
    await expectNothingDeleted(page, deleted)
  })

  test('a row picked while armed is marked rather than opened', async ({ page }) => {
    await signInWith(page, [OWNED, SHARED])

    await deleteButton(page).click()
    await row(page, OWNED).click()

    await expect(row(page, OWNED)).toHaveAttribute('data-armed', 'true')
    // Still on the dashboard: picking a tree to delete must not walk into it.
    await expect(page.getByText('Your family trees')).toBeVisible()
    await expect(page.getByTestId('delete-hint')).toHaveText('press delete again to confirm')
  })

  test('a tree this person is not an admin of cannot be picked', async ({ page }) => {
    await signInWith(page, [OWNED, SHARED])

    await deleteButton(page).click()
    await expect(row(page, SHARED)).toContainText('only an admin can delete this')

    await row(page, SHARED).click()
    await expect(row(page, SHARED)).not.toHaveAttribute('data-armed', 'true')
    await expect(page.getByTestId('delete-hint')).toHaveText('pick the tree you want to delete')
  })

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

  test('cancelling at the confirmation leaves the tree alone', async ({ page }) => {
    const deleted = await signInWith(page, [OWNED, SHARED])

    await deleteButton(page).click()
    await row(page, OWNED).click()
    await deleteButton(page).click()
    await page.getByTestId('delete-confirm-input').fill(OWNED.name)
    await page.getByTestId('delete-cancel').click()

    await expect(page.getByTestId('delete-confirm')).toBeHidden()
    await expect(row(page, OWNED)).toBeVisible()
    await expectNothingDeleted(page, deleted)

    // And the flow really is back to the start, not still armed underneath.
    await expect(page.getByTestId('delete-hint')).toBeHidden()
    await expect(row(page, OWNED)).not.toHaveAttribute('data-armed', 'true')
  })

  test('a refused delete says so and makes the name be typed again', async ({ page }) => {
    const deleted = await signInWith(page, [OWNED, SHARED], {
      status: 403,
      body: { error: 'Forbidden' },
    })

    await deleteButton(page).click()
    await row(page, OWNED).click()
    await deleteButton(page).click()
    await page.getByTestId('delete-confirm-input').fill(OWNED.name)
    await page.getByTestId('delete-confirm-btn').click()

    await expect(page.getByTestId('delete-error')).toHaveText('Only an admin of that tree can delete it')
    await expect(row(page, OWNED)).toBeVisible()
    expect(deleted).toEqual([OWNED.id])

    // Back at the picker with the tree still chosen — but the confirmation box
    // is gone, so retrying costs the name again.
    await expect(page.getByTestId('delete-confirm')).toBeHidden()
    await expect(row(page, OWNED)).toHaveAttribute('data-armed', 'true')
  })

  test('there is nothing to press when no tree is this person’s to delete', async ({ page }) => {
    await signInWith(page, [SHARED])

    await expect(row(page, SHARED)).toBeVisible()
    await expect(deleteButton(page)).toBeHidden()
  })

  test('a delete that never answers can still be walked away from', async ({ page }) => {
    // `fetch` has no timeout, so without a way out of the in-flight stage the
    // box stays disabled and the rows inert until the page is reloaded.
    await signInWith(page, [OWNED, SHARED], { status: 'hang' })

    await deleteButton(page).click()
    await row(page, OWNED).click()
    await deleteButton(page).click()
    await page.getByTestId('delete-confirm-input').fill(OWNED.name)
    await page.getByTestId('delete-confirm-btn').click()

    await expect(page.getByTestId('delete-confirm-btn')).toHaveText('Deleting…')
    await page.getByTestId('delete-cancel').click()

    await expect(page.getByTestId('delete-confirm')).toBeHidden()
    await expect(deleteButton(page)).toBeVisible()
    await expect(page.getByTestId('delete-hint')).toBeHidden()
  })

  test('the whole delete can be driven from the keyboard', async ({ page }) => {
    const deleted = await signInWith(page, [OWNED, SHARED])

    await deleteButton(page).press('Enter')
    await expect(page.getByTestId('delete-hint')).toBeVisible()

    await row(page, OWNED).click()
    await deleteButton(page).press(' ')
    await page.getByTestId('delete-confirm-input').fill(OWNED.name)
    await page.getByTestId('delete-confirm-btn').press('Enter')

    await expect(row(page, OWNED)).toBeHidden()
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
