import { test, expect, type Page } from '@playwright/test'

/**
 * The editor once the tree it was showing has been deleted.
 *
 * A deleted tree cannot be brought back, so the canvas stays: what is on it may
 * be the last copy of it anyone can read. Everything that would change it goes,
 * and the person is told why. `?gone` puts the harness in that state; a real
 * delete arriving over a real socket is tree-deleted-live.spec.ts.
 *
 * Offline: this file never reaches the server, so it never touches a real tree.
 */

const node = (page: Page, name: string) => page.locator('.react-flow__node', { hasText: name })
const panel = (page: Page) => page.locator('.ft-edit-panel')

async function select(page: Page, name: string) {
  await node(page, name).first().click()
  await expect(panel(page)).toBeVisible()
}

test.describe('a tree that has been deleted', () => {
  test.beforeEach(({ page }) => page.goto('/editor-harness.html?family&gone'))

  test('says so, in a way a screen reader hears', async ({ page }) => {
    await expect(page.getByRole('alert')).toHaveText(
      /This tree was deleted\. Nothing more can be saved here\./,
    )
  })

  test('offers nothing that would change it', async ({ page }) => {
    await select(page, 'Ann')

    await expect(page.locator('.ft-chip--spouse')).toHaveCount(0)
    await expect(page.locator('.ft-chip--child')).toHaveCount(0)
    await expect(page.locator('.ft-share-btn')).toHaveCount(0)
  })
})
