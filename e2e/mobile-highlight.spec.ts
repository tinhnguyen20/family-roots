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

/** A one-finger drag, sent as real touch events. */
async function touchDrag(page: Page, from: { x: number; y: number }, dx: number, dy: number) {
  const cdp = await page.context().newCDPSession(page)
  const send = (type: string, points: { x: number; y: number }[]) =>
    cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points })

  await send('touchStart', [from])
  const STEPS = 8
  for (let i = 1; i <= STEPS; i++) {
    await send('touchMove', [{ x: from.x + (dx * i) / STEPS, y: from.y + (dy * i) / STEPS }])
  }
  await send('touchEnd', [])
  await cdp.detach()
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

  test('with the sheet put away, a tap still only changes the reading', async ({ page }) => {
    await select(page, 'Kim')
    await sheetHandle(page).tap()
    await expect(sheetHandle(page)).toHaveAttribute('aria-expanded', 'false')
    // the canvas grew, and re-centred on Kim as it did
    await page.waitForTimeout(400)
    const before = await viewportTranslate(page)

    await option(page, 'immediate').tap()

    await expect(option(page, 'immediate')).toHaveAttribute('aria-pressed', 'true')
    expect(await dimmedNames(page)).toEqual(['Alice', 'Cleo', 'Maya', 'Miguel', 'Paul', 'Pia', 'Uwe'])
    await expect(ring(page, 'Kim')).toBeVisible()
    await expect(sheetHandle(page)).toHaveAttribute('aria-expanded', 'false')
    await page.waitForTimeout(400)
    expect(await viewportTranslate(page)).toEqual(before)
  })

  test('a finger that lands on the toolbar and slides does not drag the canvas', async ({ page }) => {
    await select(page, 'Kim')
    const before = await viewportTranslate(page)
    const box = (await option(page, 'immediate').boundingBox())!

    // Off the option and down across the paper, the way a pan would go.
    await touchDrag(page, { x: box.x + box.width / 2, y: box.y + box.height / 2 }, -60, 90)

    await page.waitForTimeout(400)
    expect(await viewportTranslate(page)).toEqual(before)
    // A slide is not a press either, and it lets go of nobody.
    await expect(option(page, 'immediate')).toHaveAttribute('aria-pressed', 'false')
    expect(await dimmedNames(page)).toEqual([])
    await expect(ring(page, 'Kim')).toBeVisible()
  })

  test('each option takes a press 44px tall, though the row is drawn shorter', async ({ page }) => {
    await select(page, 'Kim')
    const box = (await option(page, 'immediate').boundingBox())!
    expect(box.height).toBeLessThan(44)
    // How far past the drawn option a 44px band reaches, less a pixel to stay inside it.
    const reach = (44 - box.height) / 2 - 1
    const x = box.x + box.width / 2

    await page.touchscreen.tap(x, box.y - reach)
    await expect(option(page, 'immediate')).toHaveAttribute('aria-pressed', 'true')

    await page.touchscreen.tap(x, box.y + box.height + reach)
    await expect(option(page, 'immediate')).toHaveAttribute('aria-pressed', 'false')
  })
})
