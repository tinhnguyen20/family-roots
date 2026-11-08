import { test, expect, type Page } from '@playwright/test'

/**
 * What the phone's bottom sheet holds.
 *
 * The sheet used to carry a members list button, one toggle drawn in two places:
 * "⊟ All members" in the open sheet with nobody selected, and "⊟ Members" in a
 * footer under someone's entry. It listed every name in the tree and told you
 * nothing about them, and the Calendar view is the list now, so both went. The
 * rows it drew are still the sheet's search answers and its list of who can be
 * picked; this file checks that the button is gone and that search still answers.
 *
 * In the desktop project at a phone's width, with the harness's phone-shell
 * flag: the touch project lays the harness out at 980px, which is not the sheet
 * a phone gets.
 *
 * Offline: this file never reaches the server, so it never touches a real tree.
 */

const handle = (page: Page) => page.locator('.ft-sheet-handle')
const sheet = (page: Page) => page.locator('.ft-sheet')
const box = (page: Page) => page.getByLabel('Search people in this tree')
const rows = (page: Page) => page.locator('.ft-member-row')

test.describe('the phone sheet', () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 664 })
    await page.goto('/editor-harness.html?crowd&mobile')
    await expect(page.locator('.react-flow__node').first()).toBeVisible()
  })

  test('has no members list button, open or with someone in it', async ({ page }) => {
    await handle(page).click()
    await expect(handle(page)).toHaveAttribute('aria-expanded', 'true')
    await expect(sheet(page).getByText('Add member')).toBeVisible()
    await expect(sheet(page).getByText(/All members|Hide members/)).toHaveCount(0)

    // Opened from the sheet's own search, the way a phone gets to someone.
    await box(page).fill('huong')
    await rows(page).first().click()
    await expect(sheet(page).locator('.ft-edit-panel [data-entry="name"]')).toHaveValue('Hương Trần')
    // The entry is all the open sheet holds: nothing under it stands in for search.
    await expect(sheet(page).getByText(/Members/)).toHaveCount(0)
    await expect(rows(page)).toHaveCount(0)
  })

  test('typing in its search box lists the answers under it', async ({ page }) => {
    // Put away, nobody selected: the box waits in the sheet and lists nobody
    // until it is asked something.
    await expect(handle(page)).toHaveAttribute('aria-expanded', 'false')
    await expect(rows(page)).toHaveCount(0)

    // Which comes first is search's own business, checked beside its code.
    await box(page).fill('nguyen')
    await expect(rows(page)).toHaveCount(3)
    for (const name of ['Nguyễn Thị Minh Khai', 'Nguyễn Văn An', 'Nguyen Bao']) {
      await expect(rows(page).filter({ hasText: name })).toHaveCount(1)
    }

    await box(page).fill('')
    await expect(rows(page)).toHaveCount(0)
  })
})
