import { test, expect, type Page } from '@playwright/test'

/**
 * Deleting a person with the keyboard.
 *
 * React Flow has its own delete-key handling, and it operates on its internal
 * node list rather than on the Tree. Left on, it takes a person off the canvas
 * that the app never deleted — the canvas then lies until the next sync rebuilds
 * it from app state, which is what clicking anything does. So a person leaves the
 * canvas only once the app has taken them out, and stays gone after a click.
 */

const node = (page: Page, name: string) => page.locator('.react-flow__node', { hasText: name })
const actions = (page: Page) => page.getByTestId('actions')

async function select(page: Page, name: string) {
  await node(page, name).first().click()
  await expect(page.locator('.ft-edit-panel')).toBeVisible()
}

test('the keyboard deletes the selected person when the app accepts it', async ({ page }) => {
  await page.goto('/editor-harness.html?family')
  await select(page, 'Tyler')

  await page.keyboard.press('Delete')

  await expect(node(page, 'Tyler')).toHaveCount(0)
  await expect(actions(page)).toContainText('removeNode tyler')

  await node(page, 'Ada').first().click()
  await expect(node(page, 'Tyler')).toHaveCount(0)
})
