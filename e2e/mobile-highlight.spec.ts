import { test, expect, type Page } from '@playwright/test'

/**
 * The highlight toolbar under a finger.
 *
 * On a phone the toolbar stands on the canvas, over the one surface a finger
 * pans, pinches and selects on. So what is checked here is that a touch on it
 * is a press of an option and nothing besides: the tree does not move, the
 * person stays selected, and the sheet stays as it was.
 *
 * What a reading lights up, and where the toolbar stands, are highlight.spec.ts.
 * This project lays the harness out 980px wide and scales it down, so nothing
 * here says how wide anything is.
 *
 * Offline: this file never reaches the server, so it never touches a real tree.
 */

const node = (page: Page, name: string) => page.locator('.react-flow__node-person', { hasText: name }).first()
const ring = (page: Page, name: string) => node(page, name).locator('.ft-node-selected-ring')
const sheetHandle = (page: Page) => page.locator('.ft-sheet .ft-sheet-handle')
const toolbar = (page: Page, name: string) => page.getByRole('group', { name: `Highlight around ${name}` })
const option = (page: Page, id: string) => page.locator(`[data-highlight="${id}"]`)

/** The names of the people currently faded back. */
async function dimmedNames(page: Page): Promise<string[]> {
  const names = await page.locator('.ft-node--dimmed .ft-node-name').allInnerTexts()
  return names.sort()
}

/** The viewport's translate, which is what a pan would change. */
function viewportTranslate(page: Page) {
  return page.locator('.react-flow__viewport').evaluate((el) => {
    const m = new DOMMatrix(getComputedStyle(el).transform)
    return { x: Math.round(m.e), y: Math.round(m.f) }
  })
}

/** Taps a person, which on a phone also raises the sheet on them. */
async function select(page: Page, name: string) {
  await node(page, name).tap()
  await expect(ring(page, name)).toBeVisible()
  await expect(sheetHandle(page)).toHaveAttribute('aria-expanded', 'true')
  await expect(toolbar(page, name)).toBeVisible()
  // the sheet-opening re-centre settles before the spec measures anything
  await page.waitForTimeout(400)
}

test.describe('the highlight toolbar under a finger', () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 664 })
    await page.goto('/editor-harness.html?sides&mobile')
    await expect(page.locator('.react-flow__node').first()).toBeVisible()
  })

  test('a tap on an option lights the reading and changes nothing else', async ({ page }) => {
    await select(page, 'Kim')
    const before = await viewportTranslate(page)

    await option(page, 'side:mona').tap()

    await expect(option(page, 'side:mona')).toHaveAttribute('aria-pressed', 'true')
    expect(await dimmedNames(page)).toEqual(['Paul', 'Pia'])
    await expect(ring(page, 'Kim')).toBeVisible()
    await expect(sheetHandle(page)).toHaveAttribute('aria-expanded', 'true')
    // long enough for a pan or a re-centre to have landed, had the tap started one
    await page.waitForTimeout(400)
    expect(await viewportTranslate(page)).toEqual(before)
  })
})
