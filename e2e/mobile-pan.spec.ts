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
})
