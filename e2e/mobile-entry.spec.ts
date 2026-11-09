import { test, expect, type Page } from '@playwright/test'

/**
 * A person's entry on a phone, where it stands in the sheet that rises from
 * the bottom of the screen.
 *
 * The entry exists because the form it replaced did not fit: someone with two
 * partners and two children ran to more than twice the height of the sheet, so
 * opening a person showed their name and little else. What is pinned here is
 * that every relationship can still be added from the entry now that the
 * sheet's own "Define a relationship" grid is gone, and that the entry keeps to
 * under half the screen — scrolling under its name rather than covering the
 * canvas the person is on — with the bin that removes them pinned beside it.
 *
 * Offline: this file never reaches the server, so it never touches a real tree.
 */

// The harness page carries no viewport meta, so under the mobile project's
// `isMobile` it is laid out 980px wide and scaled down, and a height measured
// there says nothing about a phone. Switched off for this file: a real 390px
// layout, still with a finger for a pointer.
test.use({ isMobile: false, hasTouch: true, viewport: { width: 390, height: 664 } })

const actions = (page: Page) => page.getByTestId('actions')
const node = (page: Page, name: string) => page.locator('.react-flow__node-person', { hasText: name }).first()
const panel = (page: Page) => page.locator('.ft-edit-panel')
const openName = (page: Page) => panel(page).locator('[data-entry="name"]')
const hint = (page: Page, clause: string) => panel(page).locator(`.ft-entry-hint[data-clause="${clause}"]`)
const lead = (page: Page, clause: string) => panel(page).locator(`.ft-entry-handle[data-clause="${clause}"]`)

async function select(page: Page, name: string) {
  await node(page, name).tap()
  await expect(openName(page)).toHaveValue(name)
}

test.describe('a person’s entry on a phone', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/editor-harness.html?family&mobile')
    await expect(page.locator('.react-flow__node').first()).toBeVisible()
  })

  test('every relationship can be added from the entry', async ({ page }) => {
    await select(page, 'Ann')

    // A parent: Ann has none, so the hint stands in for the clause.
    await hint(page, 'parents').tap()
    await page.getByText('Add', { exact: true }).tap()
    await expect(actions(page)).toContainText('addRelative parent -')

    // A partner.
    await lead(page, 'partners').first().tap()
    await page.getByText('Add', { exact: true }).tap()
    await expect(actions(page)).toContainText('addRelative partner marriage')

    // A child, with the first partner unless told otherwise.
    await lead(page, 'children').tap()
    await page.getByText('Add', { exact: true }).tap()
    await expect(actions(page)).toContainText('addChild u-bob')

    // A sibling, from someone who has a parent to share: Dan, reached by his
    // name in Ann's own entry.
    await panel(page).locator('.ft-descendants [data-kin="child"]', { hasText: 'Dan' }).tap()
    await expect(openName(page)).toHaveValue('Dan')
    await lead(page, 'siblings').tap()
    await panel(page).getByText('＋ Add sibling').tap()
    await expect(actions(page)).toContainText('addRelative sibling -')
  })

  test('the entry keeps to under half the screen, and its bin stays in reach', async ({ page }) => {
    await select(page, 'Ann')

    const sheet = page.locator('.ft-sheet')
    const share = await sheet.evaluate((el) => el.getBoundingClientRect().height / window.innerHeight)
    expect(share).toBeLessThan(0.5)

    // Scrolled to its foot, the name and the bin beside it come along: whose
    // entry this is, and the way to take them off the tree.
    await sheet.locator('.ft-sheet-body').evaluate((el) => (el.scrollTop = el.scrollHeight))
    await expect(openName(page)).toBeInViewport()
    const bin = panel(page).getByRole('button', { name: 'Remove person' })
    await expect(bin).toBeInViewport()

    // A tap only asks. The box to answer in has the keyboard, and is where the
    // keyboard will not cover it.
    await bin.tap()
    const dialog = page.getByRole('dialog', { name: 'Remove “Ann”?' })
    const field = dialog.getByLabel('Type their full name to confirm')
    await expect(field).toBeFocused()
    await expect(field).toBeInViewport()
    await expect(actions(page)).not.toContainText('removeNode')

    await field.fill('Ann')
    await dialog.getByText('Remove forever', { exact: true }).tap()
    await expect(actions(page)).toContainText('removeNode ann')
  })
})
