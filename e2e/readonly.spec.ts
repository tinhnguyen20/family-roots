import { test, expect, type Page } from '@playwright/test'

/**
 * The editor as somebody who may only read it.
 *
 * `?viewer` changes one thing about the harness — the role — so everything these
 * specs assert is decided by permissions.ts and the editor reading it. A reader
 * still opens people and walks the tree; what goes is every way to change it.
 *
 * The same page under `?family` (an editor) is what the partners, parents and
 * descendants specs check, so each control here is known to exist otherwise.
 */

const node = (page: Page, name: string) => page.locator('.react-flow__node', { hasText: name })
const actions = (page: Page) => page.getByTestId('actions')
const panel = (page: Page) => page.locator('.ft-edit-panel')

async function select(page: Page, name: string) {
  await node(page, name).first().click()
  await expect(panel(page)).toBeVisible()
}

test.describe('read-only', () => {
  test.beforeEach(({ page }) => page.goto('/editor-harness.html?family&viewer'))

  test('a person opens as plain sentences, with nothing to type in or pick from', async ({ page }) => {
    await select(page, 'Ann')

    await expect(panel(page).locator('[data-entry="name"]')).toHaveText('Ann')
    await expect(panel(page).locator('input, textarea, select')).toHaveCount(0)
  })

  test('a reader is told what is recorded, and nothing about what is not', async ({ page }) => {
    await select(page, 'Ann')

    // Ann has a date of birth and no date of death, no parents and no notes.
    await expect(panel(page)).toContainText('Born 1900.')
    await expect(panel(page)).not.toContainText('died')
    await expect(page.locator('.ft-parents')).toHaveCount(0)
    await expect(page.locator('.ft-entry-hint')).toHaveCount(0)
  })

  test('selecting a person does not bring up the relationship chips', async ({ page }) => {
    await select(page, 'Ann')

    await expect(page.locator('.ft-chip')).toHaveCount(0)
    await expect(page.getByText('＋ parent')).toHaveCount(0)
    await expect(page.getByText('＋ partner')).toHaveCount(0)
  })

  test('the panel offers no way to add or remove a relationship', async ({ page }) => {
    await select(page, 'Ann')

    // Nothing that opens a clause, nothing that stands in for an empty one,
    // and so no ✕ and no picker behind either.
    await expect(panel(page).locator('[data-clause]')).toHaveCount(0)
    await expect(page.locator('.ft-entry-hint')).toHaveCount(0)
    await expect(page.locator('.ft-kin-x')).toHaveCount(0)
    await expect(page.getByText('⌫ Remove person')).toHaveCount(0)
  })

  test('a partnership is shown, and cannot be changed into another kind', async ({ page }) => {
    await select(page, 'Ann')

    await expect(page.locator('.ft-partners')).toHaveText('Married to Bob. Previously married to Tyler.')
    await expect(page.locator('.ft-partners select')).toHaveCount(0)
  })

  test('a reader still walks the tree through the panel', async ({ page }) => {
    await select(page, 'Ann')

    await page.locator('.ft-descendants [data-kin="child"]', { hasText: 'Cara' }).click()

    await expect(panel(page).locator('[data-entry="name"]')).toHaveText('Cara')
    await expect(actions(page)).toHaveText('none')
  })

  test('the canvas offers no way to add a person or lay the tree out, and still the way through it', async ({ page }) => {
    await expect(page.getByText('＋ Person')).toHaveCount(0)
    await expect(page.locator('[title="Auto-layout"]')).toHaveCount(0)
    await expect(page.getByText('Share')).toHaveCount(0)
    // Stepping through the families is a way of looking, so a reader has it.
    await expect(page.getByRole('button', { name: 'Previous family' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Next family' })).toBeEnabled()
  })

  test('the keyboard does not delete the selected person', async ({ page }) => {
    await select(page, 'Tyler')

    await page.keyboard.press('Delete')
    await page.keyboard.press('Backspace')

    await expect(node(page, 'Tyler')).toHaveCount(1)
    await expect(actions(page)).toHaveText('none')
  })

  test('a person cannot be dragged to a new place', async ({ page }) => {
    const before = await page.getByTestId('committed').textContent()

    await node(page, 'Ada').first().hover()
    await page.mouse.down()
    await page.mouse.move(600, 400, { steps: 8 })
    await page.mouse.up()

    await expect(page.getByTestId('commits')).toHaveText('none')
    await expect(page.getByTestId('committed')).toHaveText(before ?? '')
  })
})

test.describe('the same editor for someone who may edit', () => {
  test.beforeEach(({ page }) => page.goto('/editor-harness.html?family'))

  test('gets the chips, the fields and the controls', async ({ page }) => {
    await select(page, 'Ann')

    // The counterpart of every "is not there" above, so none of them can pass
    // because a selector went stale.
    await expect(panel(page).locator('[data-entry="name"]')).toBeEditable()
    await expect(panel(page).locator('[data-entry="death"]')).toBeEditable()
    await expect(page.locator('.ft-chip')).not.toHaveCount(0)
    await expect(page.locator('.ft-entry-hint[data-clause="parents"]')).toBeVisible()
    await expect(page.locator('.ft-descendants [data-clause="children"]')).toBeVisible()
    await expect(page.getByText('⌫ Remove person')).toBeVisible()
    // And opened, a clause has the ✕ and the picker a reader never gets.
    await page.locator('.ft-partners [data-clause="partners"]').first().click()
    await expect(page.locator('.ft-kin-x').first()).toBeVisible()
    await expect(page.locator('.ft-partners .ft-kin-row').first().locator('select')).toBeEnabled()
    await expect(page.getByText('＋ Person')).toBeVisible()
    await expect(page.locator('[title="Auto-layout"]')).toBeVisible()
    await expect(page.getByText('Share')).toBeVisible()
  })
})
