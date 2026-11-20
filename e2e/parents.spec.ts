import { test, expect, type Page } from '@playwright/test'

/**
 * The parents clause of a person's entry, against the real <Editor> and the
 * real ParentsEditor. What it pins is the flow the clause was added for: Dan
 * was entered under Ann alone, Bob is already on the canvas, and saying "Bob is
 * Dan's parent too" has to be possible from Dan's own entry without inventing
 * a second Bob.
 *
 * The clause is a sentence until the words in front of it are pressed; the
 * picker and the ✕ on each parent only exist while it is open.
 *
 * The harness records each control instead of applying it, so a spec can see
 * which person a control fired on.
 */

const actions = (page: Page) => page.getByTestId('actions')

async function select(page: Page, name: string) {
  await page.locator('.react-flow__node', { hasText: name }).first().click()
  await expect(page.locator('.ft-edit-panel')).toBeVisible()
}

const clause = (page: Page) => page.locator('.ft-parents')
/** "Child of": the words that open the clause on someone who has a parent. */
const lead = (page: Page) => clause(page).locator('[data-clause="parents"]')
const whichParent = (page: Page) => page.getByLabel('Who the parent is')

test.describe('parents', () => {
  test.beforeEach(({ page }) => page.goto('/editor-harness.html?family'))

  test('a second parent can be someone already on the canvas', async ({ page }) => {
    await select(page, 'Dan')
    await lead(page).click()
    // Found by typing, not by scrolling a list of everyone in the tree.
    await whichParent(page).fill('bo')
    await page.locator('[data-pick-result="bob"]').click()
    await expect(whichParent(page)).toHaveValue('Bob')
    await page.getByText('Add', { exact: true }).click()

    await expect(actions(page)).toHaveText('addParent bob')
    await expect(whichParent(page)).toHaveCount(0)
  })
})
