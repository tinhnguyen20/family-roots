import { test, expect, type Page } from '@playwright/test'

/**
 * The editor as somebody who may only read it.
 *
 * `?viewer` changes one thing about the harness — the role — so everything these
 * specs assert is decided by permissions.ts and the editor reading it. A reader
 * still opens people and walks the tree; what goes is every way to change it.
 *
 * The same page under `?family` (an editor) is what the partners, parents and
 * descendants specs check, so each control here is known to exist otherwise.
 */

const node = (page: Page, name: string) => page.locator('.react-flow__node', { hasText: name })
const actions = (page: Page) => page.getByTestId('actions')
const panel = (page: Page) => page.locator('.ft-edit-panel')

async function select(page: Page, name: string) {
  await node(page, name).first().click()
  await expect(panel(page)).toBeVisible()
}

test.describe('read-only', () => {
  test.beforeEach(({ page }) => page.goto('/editor-harness.html?family&viewer'))

  test('a person opens as plain sentences, with nothing to type in or pick from', async ({ page }) => {
    await select(page, 'Ann')

    await expect(panel(page).locator('[data-entry="name"]')).toHaveText('Ann')
    await expect(panel(page).locator('input, textarea, select')).toHaveCount(0)
  })

  test('the keyboard does not delete the selected person', async ({ page }) => {
    await select(page, 'Tyler')

    await page.keyboard.press('Delete')
    await page.keyboard.press('Backspace')

    await expect(node(page, 'Tyler')).toHaveCount(1)
    await expect(actions(page)).toHaveText('none')
  })
})
