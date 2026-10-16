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

/** Opens the sheet with nobody selected: search, then what there is to do with the tree. */
async function openSheet(page: Page) {
  await page.getByRole('button', { name: 'Open the menu' }).tap()
  await expect(page.getByRole('button', { name: 'Close the menu' })).toHaveAttribute('aria-expanded', 'true')
}

/** Opens the sheet on someone, then the members list behind its footer. */
async function openMembersOnSelected(page: Page) {
  await page.locator('.react-flow__node').first().tap()
  await expect(page.locator('.ft-sheet-footer')).toBeVisible()
  await page.getByText('⊟ Members').tap()
  await expect(page.locator('.ft-member-list')).toBeVisible()
}

test.describe('searching a tree on a phone', () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 664 })
    await page.goto('/editor-harness.html?crowd&mobile')
    await expect(page.locator('.react-flow__node').first()).toBeVisible()
  })

  test('the canvas carries no search box, because the sheet is where it lives', async ({ page }) => {
    await expect(page.locator('.ft-canvas').getByLabel('Search people in this tree')).toHaveCount(0)
    await expect(page.locator('.ft-sheet').getByLabel('Search people in this tree')).toBeVisible()
  })

  test('the search box is there with the sheet put away, before anything is tapped', async ({ page }) => {
    await expect(page.getByRole('button', { name: 'Open the menu' })).toHaveAttribute('aria-expanded', 'false')
    await expect(box(page)).toBeVisible()
  })

  test('the opened sheet offers the two things there are to do with a tree', async ({ page }) => {
    await openSheet(page)
    await expect(page.getByText('＋ Add member').first()).toBeVisible()
    await expect(page.getByText('⊟ All members')).toBeVisible()
  })

  test('the answers appear under the box without the members list being asked for', async ({ page }) => {
    await expect(page.locator('.ft-member-list')).toHaveCount(0)
    await box(page).fill('nguyen')
    await expect(rows(page)).toHaveCount(3)
  })

  test('the full list is there for the asking, and can be put away again', async ({ page }) => {
    await openSheet(page)
    await page.getByText('⊟ All members').tap()
    await expect(rows(page)).toHaveCount(17)
    await page.getByText('⊟ Hide members').tap()
    await expect(page.locator('.ft-member-list')).toHaveCount(0)
  })

  test('someone already open can still reach the box from the footer', async ({ page }) => {
    await openMembersOnSelected(page)
    await expect(box(page)).toBeVisible()
  })

  test('a query filters the members list instead of opening a list over the canvas', async ({ page }) => {
    await openSheet(page)
    await page.getByText('⊟ All members').tap()
    await expect(rows(page)).toHaveCount(17)

    await box(page).fill('nguyen')
    await expect(rows(page)).toHaveCount(3)
    // Nothing is laid over the paper: the sheet's own list is the answer.
    await expect(page.locator('.ft-search-results')).toHaveCount(0)
  })

  test('the filtered list is ranked, best first', async ({ page }) => {
    await box(page).fill('ann')
    await expect(rows(page).first()).toContainText('Ann')
    await expect(rows(page)).toHaveCount(3)
  })

  test('a name is found on a phone without its diacritics too', async ({ page }) => {
    await box(page).fill('huong')
    await expect(rows(page)).toHaveCount(1)
    await expect(rows(page).first()).toContainText('Hương Trần')
  })

  test('picking a member from the filtered list opens them', async ({ page }) => {
    await box(page).fill('huong')
    await rows(page).first().tap()
    await expect(page.locator('.ft-edit-panel [data-entry="name"]')).toHaveValue('Hương Trần')
  })

  test('a query nobody matches empties the list rather than leaving it whole', async ({ page }) => {
    await box(page).fill('zzzzzz')
    await expect(rows(page)).toHaveCount(0)
  })
})
