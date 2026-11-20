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
const who = (page: Page) => page.getByLabel('Who the partnership is with')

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

  test('changing a kind reports the union it was changed on', async ({ page }) => {
    await select(page, 'Ann')
    await open(page)

    await rowFor(page, 'Bob').locator('select').selectOption('formerMarriage')

    await expect(actions(page)).toHaveText('setKind u-bob formerMarriage')
  })

  test('a partner can be someone already on the canvas', async ({ page }) => {
    await select(page, 'Ann')
    await open(page)

    // Ann's existing partners are not offered again
    await who(page).focus()
    await expect(page.locator('[data-pick-result] .ft-search-name')).toHaveText(['Ada', 'Cara', 'Dan'])

    // Type, Enter to choose the first match
    await who(page).fill('ad')
    await who(page).press('Enter')
    await expect(who(page)).toHaveValue('Ada')
    await page.getByLabel('Kind of partnership').selectOption('formerMarriage')
    await page.getByText('Add', { exact: true }).click()

    await expect(actions(page)).toHaveText('addUnion p1 formerMarriage')
    await expect(who(page)).toHaveCount(0)
  })
})
