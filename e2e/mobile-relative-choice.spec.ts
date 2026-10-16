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
const searchBox = (page: Page) => page.locator('input[role="combobox"]')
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
        : `Choose someone already in the tree as ${name}’s ${relative}`,
  })

const onCanvas = (page: Page) => page.locator('.react-flow__node-person')

test.describe('new or existing, on a phone', () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 664 })
    await page.goto('/editor-harness.html?family&mobile')
    await expect(page.locator('.react-flow__node').first()).toBeVisible()
  })

  test('the chips ask the same question', async ({ page }) => {
    await select(page, 'Dan')

    await chip(page, '＋ parent').tap()

    await expect(option(onCanvas(page), 'new', 'parent', 'Dan')).toBeVisible()
    await expect(option(onCanvas(page), 'existing', 'parent', 'Dan')).toBeVisible()
    await expect(actions(page)).toHaveText('none')

    await option(onCanvas(page), 'new', 'parent', 'Dan').tap()
    await expect(actions(page)).toHaveText('addRelative parent -')
  })

  test('someone with two recorded parents is not offered ＋ parent', async ({ page }) => {
    await select(page, 'Cara')

    await expect(chip(page, '＋ parent')).toHaveCount(0)
    await expect(chip(page, '＋ child')).toBeVisible()
  })

  test('existing turns the sheet into the question, the box, and the people who could be picked', async ({ page }) => {
    await select(page, 'Dan')
    await chip(page, '＋ parent').tap()
    await option(onCanvas(page), 'existing', 'parent', 'Dan').tap()

    await expect(note(page)).toContainText('choosing Dan’s parent')
    await expect(note(page)).toContainText('tap a person, or search for them')
    await expect(searchBox(page)).toBeFocused()
    await expect(searchBox(page)).toHaveAttribute('placeholder', 'who is Dan’s parent?')
    // Ann is his parent already, and Dan is himself.
    await expect(listed(page)).toHaveText(['Ada', 'Bob', 'Tyler', 'Cara'])
  })

  test('typing narrows the list to the people who could be picked', async ({ page }) => {
    await select(page, 'Dan')
    await chip(page, '＋ parent').tap()
    await option(onCanvas(page), 'existing', 'parent', 'Dan').tap()

    await searchBox(page).fill('a')

    // Ann and Dan have an "a" in them too, and neither can be the answer.
    await expect(listed(page)).toHaveText(['Ada', 'Cara'])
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

  test('tapping a person on the canvas records them instead of opening them', async ({ page }) => {
    await select(page, 'Dan')
    await chip(page, '＋ parent').tap()
    await option(onCanvas(page), 'existing', 'parent', 'Dan').tap()
    await expect(note(page)).toBeVisible()

    // Cara stands beside Dan, so she is on screen once the canvas has settled
    // on him.
    await node(page, 'Cara').tap()

    await expect(actions(page)).toHaveText('addParent cara')
    await expectSelected(page, 'Dan')
  })

  test('existing starts the same picking for a child as well', async ({ page }) => {
    await select(page, 'Ann')
    await chip(page, '＋ child').tap()
    await option(onCanvas(page), 'existing', 'child', 'Ann').tap()

    await expect(note(page)).toContainText('choosing Ann’s child')
    // Cara and Dan are hers already.
    await expect(listed(page)).toHaveText(['Ada', 'Bob', 'Tyler'])

    await page.locator('.ft-member-row', { hasText: 'Ada' }).tap()
    await expect(actions(page)).toHaveText('addExistingChild p1')
    await expectSelected(page, 'Ann')
  })

  test('a tap on someone who cannot be picked records nothing, says why, and goes on waiting', async ({ page }) => {
    await select(page, 'Dan')
    await chip(page, '＋ child').tap()
    await option(onCanvas(page), 'existing', 'child', 'Dan').tap()
    await expect(note(page)).toBeVisible()

    // Cara stands beside Dan and has both her parents recorded already.
    await node(page, 'Cara').tap()

    await expect(actions(page)).toHaveText('none')
    await expect(note(page).getByRole('alert')).toHaveText('Cara already has two parents')
    await expect(listed(page)).toHaveText(['Ada', 'Bob', 'Tyler'])
    await expectSelected(page, 'Dan')
  })

  test('there is a cancel to tap, and it puts the sheet back', async ({ page }) => {
    await select(page, 'Dan')
    await chip(page, '＋ parent').tap()
    await option(onCanvas(page), 'existing', 'parent', 'Dan').tap()

    await note(page).getByText('✕ cancel').tap()

    await expect(note(page)).toHaveCount(0)
    await expectSelected(page, 'Dan')
    await expect(chip(page, '＋ parent')).toBeVisible()
    await expect(actions(page)).toHaveText('none')
  })
})

test.describe('new or existing on a phone, at the edges', () => {
  test('existing is shown locked in a tree of one', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 664 })
    await page.goto('/editor-harness.html?mobile')
    await select(page, 'Ada')

    await chip(page, '＋ parent').tap()

    const existing = option(onCanvas(page), 'existing', 'parent', 'Ada')
    await expect(existing).toBeDisabled()
    await existing.tap({ force: true })
    await expect(note(page)).toHaveCount(0)
    await expect(actions(page)).toHaveText('none')
  })

  test('someone who may only read is offered none of it', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 664 })
    await page.goto('/editor-harness.html?family&mobile&viewer')
    await select(page, 'Dan')

    await expect(chip(page, '＋ parent')).toHaveCount(0)
    await expect(chip(page, '＋ child')).toHaveCount(0)
  })
})
