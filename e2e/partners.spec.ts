import { test, expect, type Page } from '@playwright/test'

/**
 * The partners clause of a person's entry, against the real <Editor> and the
 * real PartnerEditor. The harness records what each control fired instead of
 * applying it, because the thing worth pinning here is *which union* a control
 * acts on: Ann is in two partnerships, and picking the wrong one is exactly the
 * bug this clause exists to prevent.
 *
 * Each partnership is a sentence until the words in front of one are pressed;
 * the kind pickers and the ✕ on each partner only exist while the clause is open.
 */

const actions = (page: Page) => page.getByTestId('actions')

/** Selects a person on the canvas, which opens their entry. */
async function select(page: Page, name: string) {
  await page.locator('.react-flow__node', { hasText: name }).first().click()
  await expect(page.locator('.ft-edit-panel')).toBeVisible()
}

const clause = (page: Page) => page.locator('.ft-partners')
const partners = (page: Page) => clause(page).locator('[data-kin="partner"]')
/** "add a partner": what stands in for the clause on someone who has none. */
const hint = (page: Page) => page.locator('.ft-entry-hint[data-clause="partners"]')
const who = (page: Page) => page.getByLabel('Who the partnership is with')
const openName = (page: Page) => page.locator('.ft-edit-panel [data-entry="name"]')

/** Opens the clause by the words in front of the first partnership. */
async function open(page: Page) {
  await clause(page).locator('[data-clause="partners"]').first().click()
  await expect(who(page)).toBeVisible()
}

/** One partnership's row in the open clause. */
const rowFor = (page: Page, partner: string) =>
  clause(page)
    .locator('.ft-kin-row')
    .filter({ has: page.locator('[data-kin="partner"]', { hasText: partner }) })

test.describe('partner editing', () => {
  test.beforeEach(({ page }) => page.goto('/editor-harness.html?family'))

  test('each partnership is its own sentence, worded by its kind', async ({ page }) => {
    await select(page, 'Ann')

    await expect(partners(page)).toHaveText(['Bob', 'Tyler'])
    await expect(clause(page)).toHaveText('Married to Bob. Previously married to Tyler.')
  })

  test('nothing that changes a partnership is there until the clause is opened', async ({ page }) => {
    await select(page, 'Ann')

    await expect(clause(page).locator('select')).toHaveCount(0)
    await expect(clause(page).locator('.ft-kin-x')).toHaveCount(0)
  })

  test('opened, a person with two partners gets a row for each', async ({ page }) => {
    await select(page, 'Ann')
    await open(page)

    await expect(partners(page)).toHaveText(['Bob', 'Tyler'])
    await expect(rowFor(page, 'Bob').locator('select')).toHaveValue('marriage')
    await expect(rowFor(page, 'Tyler').locator('select')).toHaveValue('formerMarriage')
  })

  test('married and previously married are the only kinds offered', async ({ page }) => {
    await select(page, 'Ann')
    await open(page)

    await expect(rowFor(page, 'Bob').locator('select option')).toHaveText([
      'Married',
      'Previously married',
    ])
  })

  test('a person with no partners gets a hint in place of the sentence', async ({ page }) => {
    await select(page, 'Ada')

    await expect(clause(page)).toHaveCount(0)
    await expect(hint(page)).toHaveText('add a partner')
  })

  test('clicking a partner opens them', async ({ page }) => {
    await select(page, 'Ann')

    await partners(page).filter({ hasText: 'Tyler' }).click()

    await expect(openName(page)).toHaveValue('Tyler')
  })

  test('adding a child is not offered here', async ({ page }) => {
    await select(page, 'Ann')
    await open(page)

    await expect(clause(page).getByText(/child/i)).toHaveCount(0)
  })

  test('changing a kind reports the union it was changed on', async ({ page }) => {
    await select(page, 'Ann')
    await open(page)

    await rowFor(page, 'Bob').locator('select').selectOption('formerMarriage')

    await expect(actions(page)).toHaveText('setKind u-bob formerMarriage')
  })

  test('removing a partnership reports that union', async ({ page }) => {
    await select(page, 'Ann')
    await open(page)

    await rowFor(page, 'Tyler').locator('.ft-kin-x').click()

    await expect(actions(page)).toHaveText('removeUnion u-tyler')
  })

  test('a partner can be someone already on the canvas', async ({ page }) => {
    await select(page, 'Ann')
    await open(page)

    // Ann's existing partners are not offered again
    await expect(who(page).locator('option')).toHaveText(['＋ a new person', 'Ada', 'Cara', 'Dan'])

    await who(page).selectOption({ label: 'Ada' })
    await page.getByLabel('Kind of partnership').selectOption('formerMarriage')
    await page.getByText('Add', { exact: true }).click()

    await expect(actions(page)).toHaveText('addUnion p1 formerMarriage')
    await expect(who(page)).toHaveCount(0)
  })

  test('a partner can be a brand-new person', async ({ page }) => {
    await select(page, 'Ada')
    await hint(page).click()
    await page.getByLabel('Kind of partnership').selectOption('formerMarriage')
    await page.getByText('Add', { exact: true }).click()

    await expect(actions(page)).toHaveText('addRelative partner formerMarriage')
  })

  test('an open clause does not follow you to the next person', async ({ page }) => {
    await select(page, 'Ann')
    await open(page)
    await who(page).selectOption({ label: 'Ada' })

    await select(page, 'Bob')

    await expect(who(page)).toHaveCount(0)
    await expect(partners(page)).toHaveText(['Ann'])
    await expect(actions(page)).toHaveText('none')
  })

  test('done leaves nothing behind', async ({ page }) => {
    await select(page, 'Ann')
    await open(page)
    await clause(page).getByText('done', { exact: true }).click()

    await expect(who(page)).toHaveCount(0)
    await expect(clause(page)).toHaveText('Married to Bob. Previously married to Tyler.')
    await expect(actions(page)).toHaveText('none')
  })
})
