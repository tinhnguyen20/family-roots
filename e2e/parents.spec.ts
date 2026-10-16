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
const parents = (page: Page) => clause(page).locator('[data-kin="parent"]')
/** "Child of": the words that open the clause on someone who has a parent. */
const lead = (page: Page) => clause(page).locator('[data-clause="parents"]')
/** "add parents": what stands in for the clause on someone who has none. */
const hint = (page: Page) => page.locator('.ft-entry-hint[data-clause="parents"]')
const whichParent = (page: Page) => page.getByLabel('Who the parent is')
const openName = (page: Page) => page.locator('.ft-edit-panel [data-entry="name"]')

test.describe('parents', () => {
  test.beforeEach(({ page }) => page.goto('/editor-harness.html?family'))

  test('the parents a person has recorded are said in one sentence', async ({ page }) => {
    await select(page, 'Cara')

    await expect(parents(page)).toHaveText(['Ann', 'Bob'])
    await expect(clause(page)).toHaveText('Child of Ann and Bob.')
  })

  test('a person with no parents gets a hint in place of the sentence', async ({ page }) => {
    await select(page, 'Ada')

    await expect(clause(page)).toHaveCount(0)
    await expect(hint(page)).toHaveText('add parents')
  })

  test('clicking a parent opens that parent', async ({ page }) => {
    await select(page, 'Cara')

    await parents(page).filter({ hasText: 'Bob' }).click()

    await expect(openName(page)).toHaveValue('Bob')
  })

  test('the picker is not there until the clause is opened', async ({ page }) => {
    await select(page, 'Dan')
    await expect(whichParent(page)).toHaveCount(0)

    await lead(page).click()

    await expect(whichParent(page)).toBeVisible()
    await expect(lead(page)).toHaveAttribute('aria-expanded', 'true')
  })

  test('a second parent can be someone already on the canvas', async ({ page }) => {
    await select(page, 'Dan')
    await lead(page).click()
    await whichParent(page).selectOption({ label: 'Bob' })
    await page.getByText('Add', { exact: true }).click()

    await expect(actions(page)).toHaveText('addParent bob')
    await expect(whichParent(page)).toHaveCount(0)
  })

  test('a parent can still be a new person, which is the default', async ({ page }) => {
    await select(page, 'Dan')
    await lead(page).click()
    await page.getByText('Add', { exact: true }).click()

    await expect(actions(page)).toHaveText('addRelative parent -')
  })

  test('the hint opens the clause ready to add', async ({ page }) => {
    await select(page, 'Ada')
    await hint(page).click()

    await expect(whichParent(page)).toBeVisible()
    await expect(hint(page)).toHaveCount(0)
  })

  test('nobody at or below a person is offered as their parent', async ({ page }) => {
    // Ann's own children cannot be her parents: the ancestry would loop.
    await select(page, 'Ann')
    await hint(page).click()

    await expect(whichParent(page).locator('option')).toHaveText([
      '＋ a new person',
      'Ada',
      'Bob',
      'Tyler',
    ])
  })

  test('a person with two parents is not offered a third', async ({ page }) => {
    await select(page, 'Cara')
    await lead(page).click()

    await expect(whichParent(page)).toHaveCount(0)
    await expect(clause(page).locator('.ft-kin-sub')).toBeVisible()
  })

  test('a parent can only be unrecorded once the clause is open', async ({ page }) => {
    await select(page, 'Cara')
    await expect(page.getByLabel('Remove Ann as a parent')).toHaveCount(0)

    await lead(page).click()
    await page.getByLabel('Remove Ann as a parent').click()

    await expect(actions(page)).toHaveText('removeParent ann')
  })

  test('done puts the clause away and adds nothing', async ({ page }) => {
    await select(page, 'Dan')
    await lead(page).click()
    await clause(page).getByText('done', { exact: true }).click()

    await expect(whichParent(page)).toHaveCount(0)
    await expect(clause(page)).toHaveText('Child of Ann.')
    await expect(actions(page)).toHaveText('none')
  })

  test('pressing the words again puts the clause away too', async ({ page }) => {
    await select(page, 'Dan')
    await lead(page).click()
    await lead(page).click()

    await expect(whichParent(page)).toHaveCount(0)
    await expect(lead(page)).toHaveAttribute('aria-expanded', 'false')
  })

  test('an open clause does not follow you to the next person', async ({ page }) => {
    await select(page, 'Dan')
    await lead(page).click()

    await select(page, 'Cara')

    await expect(whichParent(page)).toHaveCount(0)
    await expect(clause(page)).toHaveText('Child of Ann and Bob.')
    await expect(actions(page)).toHaveText('none')
  })
})
