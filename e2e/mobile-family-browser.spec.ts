import { test, expect, type Page } from '@playwright/test'

/**
 * The family bar and the parents note under a finger.
 *
 * On a phone both stand on the canvas, over the one surface a finger pans,
 * pinches and selects on. So what is checked here is that a touch on either is
 * a press of what was touched and nothing besides: the paper is not dragged,
 * and the browsing is not ended.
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

  test('a tap on an arrow steps to the next family', async ({ page }) => {
    await next(page).tap()

    await expect(bar(page)).toContainText('1 of 3')
    expect(await litNames(page)).toEqual(FIRST)

    await next(page).tap()

    await expect(bar(page)).toContainText('2 of 3')
    // Two taps on the bar and the second family is lit: neither counted as a
    // tap on the paper, which would have put everyone back.
    expect(await litNames(page)).toContain('Mark')
    expect(await litNames(page)).not.toContain('Leo')
  })
})

test('a phone opens on a family, and stacks seven children without moving anyone', async ({ page }) => {
  await page.goto('/editor-harness.html?clan&mobile&fresh')
  await expect(bar(page)).toContainText('1 of 3')

  const positions = page.getByTestId('committed')
  const saved = await positions.innerText()
  await next(page).tap()
  await expect(bar(page)).toContainText('2 of 3')

  // Two across: the third child stands under the first.
  const at = async (id: string) => (await page.locator(`.react-flow__node[data-id="${id}"]`).boundingBox())!
  await expect.poll(async () => Math.abs((await at('cal')).x - (await at('abe')).x)).toBeLessThan(1)
  expect((await at('cal')).y).toBeGreaterThan((await at('abe')).y)
  expect(await positions.innerText()).toBe(saved)
  await expect(page.getByRole('button', { name: 'Fit View' })).toBeVisible()
})

test('parents a screen away from their children are drawn beside them, and nothing is saved', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 664 })
  await page.goto('/editor-harness.html?apart&mobile&fresh')
  const committed = page.getByTestId('committed')
  const saved = await committed.innerText()
  // Opened on its one family, with nobody marked.
  await expect(bar(page)).toContainText('1 of 1')

  const at = async (id: string) => (await page.locator(`.react-flow__node[data-id="${id}"]`).boundingBox())!
  // Cat stands at x=0 and her children at x=3000; drawn, they are within a screen of each other.
  await expect.poll(async () => Math.abs((await at('cat')).x - (await at('sam')).x)).toBeLessThan(390)
  expect(await committed.innerText()).toBe(saved)
})
