import { test, expect, type Page } from '@playwright/test'

/**
 * Deleting a person.
 *
 * Every way of asking — the Delete key, the bin by a box, the bin in an entry —
 * ends at one dialog that wants the person's full name typed back, and nothing
 * leaves the tree before it is. How close a typed name has to be is
 * removePerson.test.ts.
 *
 * React Flow has its own delete-key handling, and it operates on its internal
 * node list rather than on the Tree. Left on, it takes a person off the canvas
 * that the app never deleted — the canvas then lies until the next sync rebuilds
 * it from app state, which is what clicking anything does. So a person leaves the
 * canvas only once the app has taken them out, and stays gone after a click.
 */

const node = (page: Page, name: string) => page.locator('.react-flow__node', { hasText: name })
const actions = (page: Page) => page.getByTestId('actions')
const dialog = (page: Page) => page.getByRole('dialog', { name: 'Remove “Tyler”?' })
const confirm = (page: Page) => dialog(page).getByText('Remove forever', { exact: true })

async function select(page: Page, name: string) {
  await node(page, name).first().click()
  await expect(page.locator('.ft-edit-panel')).toBeVisible()
}

test('the keyboard asks for the name, and only the name removes them', async ({ page }) => {
  await page.goto('/editor-harness.html?family')
  await select(page, 'Tyler')

  // Asked, then put away: nobody is removed by changing their mind.
  await page.keyboard.press('Delete')
  await expect(dialog(page)).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(dialog(page)).toHaveCount(0)
  await expect(node(page, 'Tyler')).toHaveCount(1)

  // A near miss is not enough, and Enter does not get round the locked button.
  await page.keyboard.press('Delete')
  await dialog(page).getByLabel('Type their full name to confirm').fill('tyler')
  await expect(dialog(page)).toContainText('capitals and accents count')
  await expect(confirm(page)).toHaveAttribute('aria-disabled', 'true')
  await page.keyboard.press('Enter')
  // Forced: Playwright will not click what says it is disabled, and a pointer
  // will — which is the click this is here to prove does nothing.
  await confirm(page).click({ force: true })
  await expect(node(page, 'Tyler')).toHaveCount(1)
  await expect(actions(page)).not.toContainText('removeNode')

  await dialog(page).getByLabel('Type their full name to confirm').fill('Tyler')
  await confirm(page).click()

  await expect(dialog(page)).toHaveCount(0)
  await expect(node(page, 'Tyler')).toHaveCount(0)
  await expect(actions(page)).toContainText('removeNode tyler')

  await node(page, 'Ada').first().click()
  await expect(node(page, 'Tyler')).toHaveCount(0)
})
