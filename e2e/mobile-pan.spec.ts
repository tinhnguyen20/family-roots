import { test, expect, type Page } from '@playwright/test'

/**
 * Panning the canvas with one finger on a phone.
 *
 * The mobile shell re-centres the selected person when the canvas resizes, so
 * the bottom sheet opening does not hide whoever was just tapped. That must not
 * cost the user their own pan: a phone resizes its canvas constantly — the URL
 * bar collapsing, a font landing, the keyboard, the sheet reflowing — and a
 * re-centre on each of those is a viewport that cannot be dragged.
 */

/** A one-finger drag, sent as real touch events. */
async function touchDrag(
  page: Page,
  from: { x: number; y: number },
  dx: number,
  dy: number,
  between?: (step: number) => Promise<void>,
) {
  const cdp = await page.context().newCDPSession(page)
  const send = (type: string, points: { x: number; y: number }[]) =>
    cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points })

  await send('touchStart', [from])
  const STEPS = 8
  for (let i = 1; i <= STEPS; i++) {
    await send('touchMove', [{ x: from.x + (dx * i) / STEPS, y: from.y + (dy * i) / STEPS }])
    await between?.(i)
  }
  await send('touchEnd', [])
  await cdp.detach()
}

/** The viewport's translate, which is what a pan is supposed to change. */
function viewportTranslate(page: Page) {
  return page.locator('.react-flow__viewport').evaluate((el) => {
    const m = new DOMMatrix(getComputedStyle(el).transform)
    return { x: Math.round(m.e), y: Math.round(m.f) }
  })
}

const moved = (a: { x: number; y: number }, b: { x: number; y: number }) =>
  Math.round(Math.hypot(b.x - a.x, b.y - a.y))

/**
 * A patch of pane with no node under it — panning is the pane's job. Low in
 * the left-hand corner: the family bar stands at the bottom centre and the zoom
 * controls in the right-hand corner, and a finger that lands on either is not
 * on the paper.
 */
async function emptyPaneSpot(page: Page) {
  const pane = (await page.locator('.react-flow__pane').boundingBox())!
  return { x: pane.x + 60, y: pane.y + pane.height - 40 }
}

const DX = -120
const DY = -80
const TRAVEL = Math.round(Math.hypot(DX, DY))

/** Taps a person, which on a phone also opens the sheet on them. */
async function selectSomeone(page: Page) {
  await page.locator('.react-flow__node').first().tap()
  await expect(page.locator('.ft-sheet-footer')).toBeVisible()
  // the sheet-opening re-centre settles before the spec measures anything
  await page.waitForTimeout(400)
}

test.describe('one-finger pan on a phone', () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 664 })
    await page.goto('/editor-harness.html?family&mobile')
    await expect(page.locator('.react-flow__node').first()).toBeVisible()
  })

  test('dragging empty canvas moves the viewport', async ({ page }) => {
    const before = await viewportTranslate(page)
    await touchDrag(page, await emptyPaneSpot(page), DX, DY)
    const after = await viewportTranslate(page)

    expect(
      moved(before, after),
      `viewport should follow the finger: ${JSON.stringify(before)} -> ${JSON.stringify(after)}`,
    ).toBeGreaterThan(TRAVEL * 0.8)
  })

  test('the pan lands with a person selected and the sheet open', async ({ page }) => {
    await selectSomeone(page)

    const before = await viewportTranslate(page)
    await touchDrag(page, await emptyPaneSpot(page), DX, DY)
    const after = await viewportTranslate(page)

    expect(
      moved(before, after),
      `viewport should follow the finger: ${JSON.stringify(before)} -> ${JSON.stringify(after)}`,
    ).toBeGreaterThan(TRAVEL * 0.8)
  })

  // Regression: the mobile re-centre was wired to every resize for as long as
  // anyone was selected, so each reflow dragged the view back onto that person.
  // On a phone something reflows the canvas constantly, which is why the user
  // could not move the viewport at all.
  test('a resize after the pan leaves the viewport where the finger left it', async ({ page }) => {
    await selectSomeone(page)

    const before = await viewportTranslate(page)
    await touchDrag(page, await emptyPaneSpot(page), DX, DY)
    const atDrop = await viewportTranslate(page)
    expect(moved(before, atDrop), 'the pan itself should land').toBeGreaterThan(TRAVEL * 0.8)

    // The URL bar collapsing, a font landing, the keyboard: all the same resize.
    await page.setViewportSize({ width: 390, height: 730 })
    await page.waitForTimeout(600)
    const settled = await viewportTranslate(page)

    expect(
      moved(atDrop, settled),
      `viewport must stay where the finger left it: ${JSON.stringify(atDrop)} -> ${JSON.stringify(settled)}`,
    ).toBeLessThan(10)
  })

  // The re-centering the fix above narrows is still the point of it: the sheet
  // opens over the bottom of the canvas, and the person just tapped must not be
  // left underneath it.
  test('tapping a person still brings them into view', async ({ page }) => {
    const before = await viewportTranslate(page)
    await selectSomeone(page)
    const after = await viewportTranslate(page)

    expect(
      moved(before, after),
      `selecting someone should centre the canvas on them: ${JSON.stringify(before)} -> ${JSON.stringify(after)}`,
    ).toBeGreaterThan(50)
  })

  // ...and it comes back for the next person, so panning away once does not
  // switch the behaviour off for the rest of the session.
  test('selecting someone else re-centres again, even after a pan', async ({ page }) => {
    await selectSomeone(page)
    await touchDrag(page, await emptyPaneSpot(page), DX, DY)
    const panned = await viewportTranslate(page)

    await page.locator('.react-flow__node').nth(1).tap()
    await page.waitForTimeout(600)
    const after = await viewportTranslate(page)

    expect(
      moved(panned, after),
      `the next selection should be brought into view: ${JSON.stringify(panned)} -> ${JSON.stringify(after)}`,
    ).toBeGreaterThan(50)
  })

  // The same defect seen from the other side: a resize landing mid-gesture makes
  // the re-centre fight the finger, so the drag only travels a fraction of the way.
  test('a resize mid-drag does not fight the finger', async ({ page }) => {
    await selectSomeone(page)

    const before = await viewportTranslate(page)
    await touchDrag(page, await emptyPaneSpot(page), DX, DY, async (step) => {
      if (step === 2) await page.setViewportSize({ width: 390, height: 730 })
    })
    await page.waitForTimeout(600)
    const settled = await viewportTranslate(page)

    expect(
      moved(before, settled),
      `the drag should travel its full distance: ${JSON.stringify(before)} -> ${JSON.stringify(settled)}`,
    ).toBeGreaterThan(TRAVEL * 0.8)
  })
})
