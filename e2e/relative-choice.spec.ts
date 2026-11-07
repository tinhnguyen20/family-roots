import { test, expect, type Page } from '@playwright/test'

/**
 * The chips around a selected person, against the real <Editor>: which of them
 * a person is offered, and what ＋ parent and ＋ child turn into once pressed.
 *
 * `?family` has every shape these need. Cara has both parents recorded (Ann and
 * Bob), Dan has only Ann, Ann is in two partnerships, and Ada is related to
 * nobody. The harness records each command instead of applying it, so a spec
 * can see which command fired and about whom; `?apply` makes it land as well.
 *
 * Offline: this file never reaches the server, so it never touches a real tree.
 */

const actions = (page: Page) => page.getByTestId('actions')
const node = (page: Page, name: string) => page.locator('.react-flow__node-person', { hasText: name }).first()

/**
 * Who is selected, read off the canvas: the dashed ring round their box. Not
 * off the details panel, which is another component's business and says the
 * same thing in markup this file has no reason to know.
 */
const ring = (page: Page, name: string) => node(page, name).locator('.ft-node-selected-ring')
const expectSelected = (page: Page, name: string) => expect(ring(page, name)).toBeVisible()

async function select(page: Page, name: string) {
  await node(page, name).click()
  await expectSelected(page, name)
}

/** A chip by what it says. Exact, so ＋ parent is not also the panel's ＋ Add parent. */
const chip = (page: Page, label: string) => page.locator('.react-flow__node-person').getByText(label, { exact: true })

/** The two options that stand in for a chip, by what a screen reader is told they do. */
const option = (page: Page, which: 'new' | 'existing', relative: 'parent' | 'child', name: string) =>
  page.locator('.react-flow__node-person').getByRole('button', {
    name:
      which === 'new'
        ? `Add a new person as ${name}’s ${relative}`
        : `Choose someone already in the tree as ${name}’s ${relative}` })

test.describe('new or existing', () => {
  test.beforeEach(({ page }) => page.goto('/editor-harness.html?family'))

  test('new adds a new person as the parent, and the chip comes back', async ({ page }) => {
    await select(page, 'Dan')
    await chip(page, '＋ parent').click()
    await option(page, 'new', 'parent', 'Dan').click()

    await expect(actions(page)).toHaveText('addRelative parent -')
    await expect(chip(page, '＋ parent')).toBeVisible()
  })
})

/** The note that says what the canvas is waiting for while a relative is picked. */
const note = (page: Page) => page.locator('[data-picking]')
const results = (page: Page) => page.locator('[data-search-result]')

/** Select someone, press their ＋ parent or ＋ child, and answer "existing". */
async function pickExisting(page: Page, name: string, relative: 'parent' | 'child') {
  await select(page, name)
  await chip(page, `＋ ${relative}`).click()
  await option(page, 'existing', relative, name).click()
  await expect(note(page)).toBeVisible()
}

test.describe('picking someone already in the tree', () => {
  test.beforeEach(({ page }) => page.goto('/editor-harness.html?family'))

  test('clicking a search result records that person', async ({ page }) => {
    await pickExisting(page, 'Dan', 'parent')

    await page.keyboard.type('tyl')
    await results(page).first().click()

    await expect(actions(page)).toHaveText('addParent tyler')
    await expectSelected(page, 'Dan')
  })

  test('clicking a person on the canvas records them as the parent', async ({ page }) => {
    await pickExisting(page, 'Dan', 'parent')

    await node(page, 'Bob').click()

    await expect(actions(page)).toHaveText('addParent bob')
    await expect(note(page)).toHaveCount(0)
    // Bob was pointed at, not opened.
    await expectSelected(page, 'Dan')
  })
})
