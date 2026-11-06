import { test, expect, type Page } from '@playwright/test'

/**
 * The family bar and the parents note under a finger.
 *
 * On a phone both stand on the canvas, over the one surface a finger pans,
 * pinches and selects on. So what is checked here is that a touch on either is
 * a press of what was touched and nothing besides: the paper is not dragged,
 * the browsing is not ended, and the sheet stays as it was.
 *
 * Which families are stops, what the note says and whether a family fits the
 * screen are family-browser.spec.ts. This project lays the harness out 980px
 * wide and scales it down, so nothing here says how wide anything is.
 *
 * `?clan`: Leo and Lena with Olga, then Mark and Mia with their seven, then
 * Quinn with Rita; Lena, Mark and Quinn are children of Hana and Hugo.
 *
 * Offline: this file never reaches the server, so it never touches a real tree.
 */

const bar = (page: Page) => page.getByRole('group', { name: 'Browse families' })
const next = (page: Page) => page.getByRole('button', { name: 'Next family' })
const sheetHandle = (page: Page) => page.locator('.ft-sheet .ft-sheet-handle')

/** The names of the people left at full strength. */
async function litNames(page: Page): Promise<string[]> {
  const names = await page.locator('.ft-node:not(.ft-node--dimmed) .ft-node-name').allInnerTexts()
  return names.sort()
}

const FIRST = ['Lena', 'Leo', 'Olga']

test.describe('the family bar under a finger', () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 664 })
    await page.goto('/editor-harness.html?clan&mobile')
    await expect(page.locator('.react-flow__node').first()).toBeVisible()
  })

  test('a tap on an arrow steps to the next family and leaves the sheet as it was', async ({ page }) => {
    await next(page).tap()

    await expect(bar(page)).toContainText('1 of 3')
    expect(await litNames(page)).toEqual(FIRST)
    await expect(sheetHandle(page)).toHaveAttribute('aria-expanded', 'false')

    await next(page).tap()

    await expect(bar(page)).toContainText('2 of 3')
    // Two taps on the bar and the second family is lit: neither counted as a
    // tap on the paper, which would have put everyone back.
    expect(await litNames(page)).toContain('Mark')
    expect(await litNames(page)).not.toContain('Leo')
    await expect(sheetHandle(page)).toHaveAttribute('aria-expanded', 'false')
  })
})
