import { test, expect, type Page } from '@playwright/test'

/**
 * The children clause of a person's entry, against the real <Editor> and the
 * real DescendantsEditor. It is the only place in the entry a child is added,
 * so what these specs pin is that the couple a child lands under is the couple
 * that was asked for — Ann has two partnerships and a child outside both, and
 * the harness records which of those each control fired on.
 */

const actions = (page: Page) => page.getByTestId('actions')

async function select(page: Page, name: string) {
  await page.locator('.react-flow__node', { hasText: name }).first().click()
  await expect(page.locator('.ft-edit-panel')).toBeVisible()
}

const clause = (page: Page) => page.locator('.ft-descendants')
/** "Parent of": the words that open the clause on someone who has a child. */
const lead = (page: Page) => clause(page).locator('[data-clause="children"]')
const otherParent = (page: Page) => page.getByLabel('The child’s other parent')

test.describe('children', () => {
  test.beforeEach(({ page }) => page.goto('/editor-harness.html?family'))

  test('the child is added to the couple that was chosen, not the first one', async ({ page }) => {
    await select(page, 'Ann')
    await lead(page).click()
    await otherParent(page).selectOption({ label: 'with Tyler' })
    await page.getByText('Add', { exact: true }).click()

    await expect(actions(page)).toHaveText('addChild u-tyler')
    await expect(otherParent(page)).toHaveCount(0)
  })

  test('a child can be someone already on the canvas, found by name', async ({ page }) => {
    // Dan has Ann as his only recorded parent; Bob says Dan is his too.
    await select(page, 'Bob')
    await lead(page).click()
    const who = page.getByLabel('Who the child is')
    await who.fill('dan')
    await who.press('Enter')
    // Only Bob's own parentage is recorded, so the couple is not asked.
    await expect(otherParent(page)).toHaveCount(0)
    await who.press('Enter')

    await expect(actions(page)).toHaveText('addExistingChild dan')
    await expect(who).toHaveCount(0)
  })
})
