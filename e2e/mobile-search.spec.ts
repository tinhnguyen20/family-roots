import { test, expect, type Page } from '@playwright/test'

/**
 * Searching a tree from a phone.
 *
 * The narrow shell has no canvas to lay a list of answers over, and it already
 * has a list of everyone in the sheet — so there the box filters that list
 * rather than bringing a second one of its own. Same ranking, uncapped, because
 * a sheet is a list a thumb can scroll.
 *
 * With nobody selected the sheet *is* the way into the tree, so the box leads
 * it: it waits in the sheet even put away, so nothing has to be tapped to reach
 * it, and the list answers underneath without being asked for. It went two taps
 * deep behind "⊟ Members" once, which is what most of this file is here to stop
 * happening again.
 *
 * Offline: this file never reaches the server, so it never touches a real tree.
 */

const box = (page: Page) => page.getByLabel('Search people in this tree')
const rows = (page: Page) => page.locator('.ft-member-row')

test.describe('searching a tree on a phone', () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 664 })
    await page.goto('/editor-harness.html?crowd&mobile')
    await expect(page.locator('.react-flow__node').first()).toBeVisible()
  })

  test('picking a member from the filtered list opens them', async ({ page }) => {
    await box(page).fill('huong')
    await rows(page).first().tap()
    await expect(page.locator('.ft-edit-panel [data-entry="name"]')).toHaveValue('Hương Trần')
  })
})
