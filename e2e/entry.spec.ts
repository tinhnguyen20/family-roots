import { test, expect, type Page } from '@playwright/test'

/**
 * A person's entry: the details panel, written as a few sentences and changed
 * where it stands.
 *
 * The clauses each have a spec of their own (parents, partners, descendants,
 * nicknames) for what they record. This one is about the entry as a whole: what
 * it says and leaves unsaid, the blanks, that one clause is open at a time, the
 * siblings clause, and where the keyboard is left afterwards.
 *
 * `?family`: Ann is with Bob and was with Tyler; Cara is hers and Bob's, Dan is
 * hers alone, and Ada is related to nobody. `?apply` makes an edit land, which
 * a spec that types into a blank needs — without it the harness only records.
 *
 * Offline: this file never reaches the server, so it never touches a real tree.
 */

const actions = (page: Page) => page.getByTestId('actions')
const node = (page: Page, name: string) => page.locator('.react-flow__node', { hasText: name }).first()
const panel = (page: Page) => page.locator('.ft-edit-panel')
const blank = (page: Page, entry: string) => panel(page).locator(`[data-entry="${entry}"]`)

async function select(page: Page, name: string) {
  await node(page, name).click()
  await expect(panel(page)).toBeVisible()
  // The sidebar slides open over 0.18s, and a line measured on the way wraps early.
  await expect(page.locator('.ft-sidebar')).toHaveCSS('width', '320px')
}

test.describe('blanks', () => {
  test.beforeEach(({ page }) => page.goto('/editor-harness.html?family&apply'))

  test('the name is changed where it stands, and Enter leaves it', async ({ page }) => {
    await select(page, 'Ada')

    await blank(page, 'name').fill('Adelaide')
    await blank(page, 'name').press('Enter')

    await expect(blank(page, 'name')).toHaveValue('Adelaide')
    await expect(blank(page, 'name')).not.toBeFocused()
    await expect(page.locator('.react-flow__node', { hasText: 'Adelaide' })).toHaveCount(1)
  })

  test('Backspace in a blank edits it, and removes nobody', async ({ page }) => {
    await select(page, 'Ada')
    const year = panel(page).getByLabel('Year of birth', { exact: true })

    // End first: a click lands the caret wherever in the year the pointer was.
    // The year blank holds what is typed as a draft until it is a whole year,
    // so it is read before the caret leaves it.
    await year.click()
    await page.keyboard.press('End')
    await page.keyboard.press('Backspace')
    await expect(year).toHaveValue('190')
    await blank(page, 'notes').click()
    await page.keyboard.press('Backspace')

    await expect(page.locator('.react-flow__node', { hasText: 'Ada' })).toHaveCount(1)
    await expect(actions(page)).toHaveText('none')
  })
})
