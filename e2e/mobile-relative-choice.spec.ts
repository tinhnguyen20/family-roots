import { test, expect, type Page } from '@playwright/test'

/**
 * ＋ parent and ＋ child on a phone: the same question the chips ask on a wide
 * screen, answered through the sheet.
 *
 * The narrow shell has no search box on the canvas and no Escape key. So
 * "existing" turns the sheet into the question, the box to answer it in, and
 * the list of people who could be the answer — and a tap on the canvas still
 * counts, for whoever is close enough to see.
 *
 * `?family`: Cara has both parents recorded (Ann and Bob), Dan has only Ann.
 *
 * Offline: this file never reaches the server, so it never touches a real tree.
 */

const actions = (page: Page) => page.getByTestId('actions')
const node = (page: Page, name: string) => page.locator('.react-flow__node-person', { hasText: name }).first()
const sheet = (page: Page) => page.locator('.ft-sheet')
/** Who is selected, read off the canvas rather than off the details panel's markup. */
const expectSelected = (page: Page, name: string) =>
  expect(node(page, name).locator('.ft-node-selected-ring')).toBeVisible()
const note = (page: Page) => page.locator('[data-picking]')
const listed = (page: Page) => page.locator('.ft-member-row .ft-member-name')

async function select(page: Page, name: string) {
  await node(page, name).tap()
  await expectSelected(page, name)
  // The sheet rises over the canvas and the canvas re-centres on whoever was
  // tapped; the handle says so once it has.
  await expect(sheet(page).locator('.ft-sheet-handle')).toHaveAttribute('aria-expanded', 'true')
}

const chip = (page: Page, label: string) => page.locator('.react-flow__node-person').getByText(label, { exact: true })

/** One of the two answers, standing beside the person. */
const option = (scope: ReturnType<typeof sheet>, which: 'new' | 'existing', relative: 'parent' | 'child', name: string) =>
  scope.getByRole('button', {
    name:
      which === 'new'
        ? `Add a new person as ${name}’s ${relative}`
        : `Choose someone already in the tree as ${name}’s ${relative}` })

const onCanvas = (page: Page) => page.locator('.react-flow__node-person')

test.describe('new or existing, on a phone', () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 664 })
    await page.goto('/editor-harness.html?family&mobile')
    await expect(page.locator('.react-flow__node').first()).toBeVisible()
  })

  test('tapping someone in the list records them, and the sheet goes back to the person', async ({ page }) => {
    await select(page, 'Dan')
    await chip(page, '＋ parent').tap()
    await option(onCanvas(page), 'existing', 'parent', 'Dan').tap()

    await page.locator('.ft-member-row', { hasText: 'Bob' }).tap()

    await expect(actions(page)).toHaveText('addParent bob')
    // The question, its box and its list all go; Dan is still who is open.
    await expect(note(page)).toHaveCount(0)
    await expect(listed(page)).toHaveCount(0)
    await expectSelected(page, 'Dan')
  })
})
