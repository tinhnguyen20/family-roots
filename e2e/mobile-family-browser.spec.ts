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
const previous = (page: Page) => page.getByRole('button', { name: 'Previous family' })
const next = (page: Page) => page.getByRole('button', { name: 'Next family' })
const note = (page: Page) => page.getByRole('group', { name: 'Whose children the parents are' })
const grandparent = (page: Page, name: string) => note(page).getByRole('button', { name: new RegExp(`^${name}`) })
const sheetHandle = (page: Page) => page.locator('.ft-sheet .ft-sheet-handle')

/** The names of the people left at full strength. */
async function litNames(page: Page): Promise<string[]> {
  const names = await page.locator('.ft-node:not(.ft-node--dimmed) .ft-node-name').allInnerTexts()
  return names.sort()
}

/** The viewport's transform, which is what a pan or a step would change. */
function viewport(page: Page) {
  return page.locator('.react-flow__viewport').evaluate((el) => {
    const m = new DOMMatrix(getComputedStyle(el).transform)
    return { x: Math.round(m.e), y: Math.round(m.f), zoom: Number(m.a.toFixed(3)) }
  })
}

/** The same, once a step has finished gliding. */
async function settledViewport(page: Page) {
  let last = await viewport(page)
  for (let tries = 0; tries < 30; tries++) {
    await page.waitForTimeout(200)
    const now = await viewport(page)
    if (JSON.stringify(now) === JSON.stringify(last)) return now
    last = now
  }
  throw new Error('the canvas never stopped moving')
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

const FIRST = ['Lena', 'Leo', 'Olga']
const HANAS = ['Hana', 'Hugo', 'Lena', 'Mark', 'Nora', 'Quinn']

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

  test('with the sheet open, a tap on an arrow leaves it open', async ({ page }) => {
    await sheetHandle(page).tap()
    await expect(sheetHandle(page)).toHaveAttribute('aria-expanded', 'true')

    await next(page).tap()

    await expect(bar(page)).toContainText('1 of 3')
    expect(await litNames(page)).toEqual(FIRST)
    await expect(sheetHandle(page)).toHaveAttribute('aria-expanded', 'true')
  })

  test('a tap on a name in the note goes up, and changes nothing else', async ({ page }) => {
    await next(page).tap()
    await expect(note(page)).toBeVisible()

    await grandparent(page, 'Hana').tap()

    await expect(bar(page)).toContainText('above 1 of 3')
    expect(await litNames(page)).toEqual(HANAS)
    await expect(sheetHandle(page)).toHaveAttribute('aria-expanded', 'false')
  })

  test('a tap moves the canvas to the family and nowhere else', async ({ page }) => {
    await next(page).tap()
    await expect(bar(page)).toContainText('1 of 3')
    const framed = await settledViewport(page)

    // The same family asked for again: had the first tap also dragged the
    // paper, this is where the difference would show.
    await bar(page).getByRole('button', { name: /^1 of 3/ }).tap()

    expect(await settledViewport(page)).toEqual(framed)
    expect(await litNames(page)).toEqual(FIRST)
  })

  test('a finger that lands on the bar and slides does not drag the canvas', async ({ page }) => {
    await next(page).tap()
    await expect(bar(page)).toContainText('1 of 3')
    const before = await settledViewport(page)
    const box = (await next(page).boundingBox())!

    // Off the arrow and up across the paper, the way a pan would go.
    await touchDrag(page, { x: box.x + box.width / 2, y: box.y + box.height / 2 }, -70, -120)

    expect(await settledViewport(page)).toEqual(before)
    // A slide is not a press either: the arrows stand where they stood.
    await expect(bar(page)).toContainText('1 of 3')
    expect(await litNames(page)).toEqual(FIRST)
  })

  test('a finger that lands on the note and slides does not drag the canvas', async ({ page }) => {
    await next(page).tap()
    await expect(note(page)).toBeVisible()
    const before = await settledViewport(page)
    const box = (await grandparent(page, 'Hana').boundingBox())!

    await touchDrag(page, { x: box.x + box.width / 2, y: box.y + box.height / 2 }, 60, -120)

    expect(await settledViewport(page)).toEqual(before)
    await expect(bar(page)).toContainText('1 of 3')
    expect(await litNames(page)).toEqual(FIRST)
  })

  // This project lays the page out wide and scales it down, so a box 44px
  // wide can measure a hair under: the widths are compared to the half pixel.
  const FULL_PRESS = 43.5

  test('an arrow takes a press 44px tall and as wide', async ({ page }) => {
    const box = (await next(page).boundingBox())!
    expect(box.width).toBeGreaterThanOrEqual(FULL_PRESS)
    // How far past the drawn arrow a 44px band reaches, less a pixel to stay inside it.
    const reach = Math.max(0, (44 - box.height) / 2 - 1)
    const x = box.x + box.width / 2

    await page.touchscreen.tap(x, box.y - reach)
    await expect(bar(page)).toContainText('1 of 3')

    await page.touchscreen.tap(x, box.y + box.height + reach)
    await expect(bar(page)).toContainText('2 of 3')

    const back = (await previous(page).boundingBox())!
    expect(back.width).toBeGreaterThanOrEqual(FULL_PRESS)
    await page.touchscreen.tap(back.x + back.width / 2, back.y - reach)
    await expect(bar(page)).toContainText('1 of 3')
  })

  test('the position takes a press 44px tall too', async ({ page }) => {
    await next(page).tap()
    await next(page).tap()
    await grandparent(page, 'Hana').tap()
    await expect(bar(page)).toContainText('above 2 of 3')
    const place = bar(page).getByRole('button', { name: /^above 2 of 3/ })
    const box = (await place.boundingBox())!
    expect(box.height).toBeLessThan(44)
    // The band reaches further up than down: the sheet's handle is just
    // beneath, and a touch that close to the handle is the handle's.
    const [up, down] = [13.5, 5.5]
    expect(up + box.height + down).toBeGreaterThanOrEqual(44)

    // The top of the band goes back down to the place.
    await page.touchscreen.tap(box.x + box.width / 2, box.y - up)
    await expect(bar(page)).not.toContainText('above')
    await expect(bar(page)).toContainText('2 of 3')

    await grandparent(page, 'Hana').tap()
    await expect(bar(page)).toContainText('above 2 of 3')
    // Long enough that the next tap is one of its own and not half of a double tap.
    await settledViewport(page)
    const again = (await place.boundingBox())!

    // And so does the bottom of it, with the sheet left as it was.
    await page.touchscreen.tap(again.x + again.width / 2, again.y + again.height + down)
    await expect(bar(page)).not.toContainText('above')
    await expect(sheetHandle(page)).toHaveAttribute('aria-expanded', 'false')
  })

  test('each name in the note takes a press as tall as its line, and two lines never share one', async ({ page }) => {
    await next(page).tap()
    await expect(note(page)).toBeVisible()
    const khai = (await grandparent(page, 'Nguyễn Thị Minh Khai').boundingBox())!
    const hana = (await grandparent(page, 'Hana').boundingBox())!

    expect(khai.height).toBeGreaterThanOrEqual(28)
    expect(hana.height).toBeGreaterThanOrEqual(28)
    // Leo's line is over Lena's, and where one name's press ends the other's begins.
    expect(khai.y + khai.height).toBeLessThanOrEqual(hana.y)

    // The very top of the lower name's press is still that name.
    await page.touchscreen.tap(hana.x + hana.width / 2, hana.y + 2)
    await expect(bar(page)).toContainText('above 1 of 3')
    expect(await litNames(page)).toEqual(HANAS)
  })
})
