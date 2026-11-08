import { test, expect, type Page } from '@playwright/test'
import { READABLE_ZOOM } from '../src/family-tree/framing'

/**
 * Searching a tree from a phone.
 *
 * The narrow shell has no canvas to lay a list of answers over, and it already
 * has a list of everyone in the sheet — so there the box filters that list
 * rather than bringing a second one of its own. Same ranking, uncapped, because
 * a sheet is a list a thumb can scroll.
 *
 * The box is the sheet's first line whatever else the sheet holds, and the sheet
 * cannot be put away, so nothing ever has to be tapped to reach it. It went two
 * taps deep behind "⊟ Members" once, and then one tap deep behind the sheet's
 * handle, which is what most of this file is here to stop happening again.
 *
 * Offline: this file never reaches the server, so it never touches a real tree.
 */

const box = (page: Page) => page.getByLabel('Search people in this tree')
const rows = (page: Page) => page.locator('.ft-member-row')
const openName = (page: Page) => page.locator('.ft-edit-panel [data-entry="name"]')

/** How far in the canvas is, off the viewport's transform. */
function zoom(page: Page) {
  return page
    .locator('.react-flow__viewport')
    .evaluate((el) => Number(new DOMMatrix(getComputedStyle(el).transform).a.toFixed(2)))
}

/**
 * Two fingers on the paper drawn from `fromGap` apart to `toGap`, sent as real
 * touch events: closer together zooms out. Low on the left, clear of the family
 * bar at the bottom centre and the controls in the right-hand corner — a finger
 * that lands on either, or on a person, is not on the paper.
 */
async function pinch(page: Page, fromGap: number, toGap: number) {
  const pane = (await page.locator('.react-flow__pane').boundingBox())!
  const y = pane.y + pane.height - 40
  const middle = pane.x + 20 + Math.max(fromGap, toGap) / 2
  const fingers = (gap: number) => [
    { id: 0, x: middle - gap / 2, y },
    { id: 1, x: middle + gap / 2, y },
  ]

  const cdp = await page.context().newCDPSession(page)
  const send = (type: string, touchPoints: { id: number; x: number; y: number }[]) =>
    cdp.send('Input.dispatchTouchEvent', { type, touchPoints })
  await send('touchStart', fingers(fromGap))
  const STEPS = 8
  for (let i = 1; i <= STEPS; i++) await send('touchMove', fingers(fromGap + ((toGap - fromGap) * i) / STEPS))
  await send('touchEnd', [])
  await cdp.detach()
}

test.describe('searching a tree on a phone', () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 664 })
    await page.goto('/editor-harness.html?crowd&mobile')
    await expect(page.locator('.react-flow__node').first()).toBeVisible()
  })

  // With somebody open the box is still above their entry, and its answers
  // stand in for the entry while a name is being typed.
  test('the box stays at the top of the sheet, whoever is open', async ({ page }) => {
    await box(page).fill('huong')
    await rows(page).first().tap()
    await expect(openName(page)).toHaveValue('Hương Trần')
    await expect(box(page)).toBeInViewport()

    await box(page).fill('kim')
    await expect(openName(page)).toHaveCount(0)
    await rows(page).first().tap()
    await expect(openName(page)).toHaveValue('Kim')
    await expect(box(page)).toBeInViewport()
  })

  // The sheet rising over whoever was picked re-centres on them, and it did so
  // at whatever zoom the canvas was passing through on its way in — a frame or
  // two into the glide, which is the zoom it started from. So the canvas came
  // to them and their name stayed too small to read.
  //
  // Then the other way: a pinch is the user's own, and the next resize (the URL
  // bar, the keyboard) must not take back what they did.
  test('picking a member from a zoomed-out canvas brings them in close enough to read', async ({ page }) => {
    // Fingers do the zooming on a phone: the controls keep Fit, and lose + and −.
    await expect(page.getByRole('button', { name: /^Zoom (In|Out)$/ })).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Fit View' })).toBeVisible()

    await pinch(page, 300, 100)
    await expect.poll(() => zoom(page)).toBeLessThan(0.6)

    await box(page).fill('huong')
    await rows(page).first().tap()

    await expect.poll(() => zoom(page)).toBeGreaterThanOrEqual(READABLE_ZOOM)

    await pinch(page, 200, 140)
    await expect.poll(() => zoom(page)).toBeLessThan(READABLE_ZOOM)
    await page.setViewportSize({ width: 390, height: 600 })
    // Longer than a re-centre takes, so one that was going to happen has.
    await page.waitForTimeout(500)

    expect(await zoom(page)).toBeLessThan(READABLE_ZOOM)
  })
})
