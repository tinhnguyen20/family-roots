import { test, expect, type Page } from '@playwright/test'

/**
 * Deleting a person with the keyboard.
 *
 * React Flow has its own delete-key handling, and it operates on its internal
 * node list rather than on the Tree. Left on, it takes a person off the canvas
 * that the app never deleted — the canvas then lies until the next sync rebuilds
 * it from app state, which is what clicking anything does. `?refuse` pins that:
 * the app declines the removal, so nothing may leave the canvas.
 */

const node = (page: Page, name: string) => page.locator('.react-flow__node', { hasText: name })
const actions = (page: Page) => page.getByTestId('actions')

async function select(page: Page, name: string) {
  await node(page, name).first().click()
  await expect(page.locator('.ft-edit-panel')).toBeVisible()
}

for (const key of ['Delete', 'Backspace']) {
  test(`${key} does not take a person off the canvas the app kept`, async ({ page }) => {
    await page.goto('/editor-harness.html?family&refuse')
    await select(page, 'Tyler')

    await page.keyboard.press(key)
    await expect(node(page, 'Tyler')).toHaveCount(1)

    // the next sync must not resurrect anything either
    await node(page, 'Ada').first().click()
    await expect(node(page, 'Tyler')).toHaveCount(1)
  })
}

test('Backspace inside a panel picker edits the field, it does not delete anyone', async ({
  page,
}) => {
  await page.goto('/editor-harness.html?family')
  await select(page, 'Dan')
  await page.locator('.ft-parents [data-clause="parents"]').click()

  await page.getByLabel('Who the parent is').press('Backspace')

  await expect(node(page, 'Dan')).toHaveCount(1)
  await expect(actions(page)).toHaveText('none')
})

test('the keyboard deletes the selected person when the app accepts it', async ({ page }) => {
  await page.goto('/editor-harness.html?family')
  await select(page, 'Tyler')

  await page.keyboard.press('Delete')

  await expect(node(page, 'Tyler')).toHaveCount(0)
  await expect(actions(page)).toContainText('removeNode tyler')

  await node(page, 'Ada').first().click()
  await expect(node(page, 'Tyler')).toHaveCount(0)
})
