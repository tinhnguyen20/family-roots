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
const children = (page: Page) => clause(page).locator('[data-kin="child"]')
/** "Parent of": the words that open the clause on someone who has a child. */
const lead = (page: Page) => clause(page).locator('[data-clause="children"]')
/** "add a child": what stands in for the clause on someone who has none. */
const hint = (page: Page) => page.locator('.ft-entry-hint[data-clause="children"]')
const otherParent = (page: Page) => page.getByLabel('The child’s other parent')
const openName = (page: Page) => page.locator('.ft-edit-panel [data-entry="name"]')

test.describe('children', () => {
  test.beforeEach(({ page }) => page.goto('/editor-harness.html?family'))

  test('children are said with the parent they were had with', async ({ page }) => {
    await select(page, 'Ann')

    await expect(children(page)).toHaveText(['Cara', 'Dan'])
    // Dan has no second parent recorded, and the sentence says nothing about one.
    await expect(clause(page)).toHaveText('Parent of Cara (with Bob) and Dan.')
  })

  test('a person with no children gets a hint in place of the sentence', async ({ page }) => {
    await select(page, 'Ada')

    await expect(clause(page)).toHaveCount(0)
    await expect(hint(page)).toHaveText('add a child')
  })

  test('clicking a child opens that child', async ({ page }) => {
    await select(page, 'Ann')

    await children(page).filter({ hasText: 'Cara' }).click()

    await expect(openName(page)).toHaveValue('Cara')
  })

  test('clicking the other parent opens them', async ({ page }) => {
    await select(page, 'Ann')

    await clause(page).locator('[data-kin="coparent"]', { hasText: 'Bob' }).click()

    await expect(openName(page)).toHaveValue('Bob')
  })

  test('a person with no partner is not asked who the other parent is', async ({ page }) => {
    await select(page, 'Ada')

    await hint(page).click()

    await expect(otherParent(page)).toHaveCount(0)
    await expect(actions(page)).toHaveText('addChild alone p1')
  })

  test('a person with partners is asked which couple the child belongs to', async ({ page }) => {
    await select(page, 'Ann')
    await lead(page).click()

    await expect(otherParent(page).locator('option')).toHaveText([
      'with Bob',
      'with Tyler',
      'no second parent',
    ])
  })

  test('the child is added to the couple that was chosen, not the first one', async ({ page }) => {
    await select(page, 'Ann')
    await lead(page).click()
    await otherParent(page).selectOption({ label: 'with Tyler' })
    await page.getByText('Add', { exact: true }).click()

    await expect(actions(page)).toHaveText('addChild u-tyler')
    await expect(otherParent(page)).toHaveCount(0)
  })

  test('the first partner is the default, so Add alone is enough', async ({ page }) => {
    await select(page, 'Ann')
    await lead(page).click()
    await page.getByText('Add', { exact: true }).click()

    await expect(actions(page)).toHaveText('addChild u-bob')
  })

  test('choosing no second parent records the child under one parent', async ({ page }) => {
    await select(page, 'Ann')
    await lead(page).click()
    await otherParent(page).selectOption({ label: 'no second parent' })
    await page.getByText('Add', { exact: true }).click()

    await expect(actions(page)).toHaveText('addChild alone ann')
  })

  test('a child cannot be unrecorded from their parent’s entry', async ({ page }) => {
    // That is done from the child's own parents clause, where it says whose
    // parent is being unrecorded.
    await select(page, 'Ann')
    await lead(page).click()

    await expect(clause(page).locator('.ft-kin-x')).toHaveCount(0)
  })

  test('done puts the clause away and adds nothing', async ({ page }) => {
    await select(page, 'Ann')
    await lead(page).click()
    await clause(page).getByText('done', { exact: true }).click()

    await expect(otherParent(page)).toHaveCount(0)
    await expect(actions(page)).toHaveText('none')
  })

  test('an open clause does not follow you to the next person', async ({ page }) => {
    await select(page, 'Ann')
    await lead(page).click()

    await select(page, 'Bob')

    await expect(otherParent(page)).toHaveCount(0)
    await expect(actions(page)).toHaveText('none')
  })
})
