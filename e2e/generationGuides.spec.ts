import { test, expect, type Page } from '@playwright/test'

// d3-drag consumes the first pointer move as the drag start (see drag.spec.ts), so a
// drag of STEPS fixed-size DY steps only actually travels (STEPS - 1) * DY.
const DY = -24
const STEPS = 9
const TRAVEL = (STEPS - 1) * DY

/** Drags the node named `name` vertically by fixed DY-sized steps, per drag.spec.ts's pattern. */
async function dragNodeVertically(page: Page, name: string) {
  const node = page.locator('.react-flow__node', { hasText: name })
  await expect(node).toBeVisible()

  const start = (await node.boundingBox())!
  const cx = start.x + start.width / 2
  const cy = start.y + start.height / 2

  await page.mouse.move(cx, cy)
  await page.mouse.down()
  for (let i = 1; i <= STEPS; i++) {
    await page.mouse.move(cx, cy + i * DY)
  }
  await page.mouse.up()
}

test.describe('generation guide lines', () => {
  // ?sides seeds three real generations (Maya/Miguel/Pia/Paul at the top, down through
  // Alice/Uwe/Mona/Dave, down to Cleo/Kim/Sara) — see editorHarness.tsx.
  test.beforeEach(({ page }) => page.goto('/editor-harness.html?sides'))

  test('hidden by default, and the toggle switches them on and off', async ({ page }) => {
    const toggle = page.locator('[title="Generation guides"]')
    await expect(toggle).toBeVisible()
    await expect(page.getByTestId('committed')).toBeVisible() // sanity: canvas mounted

    // No line is drawn until the toggle is pressed.
    await expect(page.locator('text=+1')).toHaveCount(0)

    await toggle.click()
    await expect(toggle).toHaveAttribute('aria-pressed', 'true')
    await expect(page.locator('text=+1')).toBeVisible()
    await expect(page.locator('text=+2')).toBeVisible()

    await toggle.click()
    await expect(toggle).toHaveAttribute('aria-pressed', 'false')
    await expect(page.locator('text=+1')).toHaveCount(0)
  })

  test('a node dragged close to a line lands centered on it, not where it was dropped', async ({ page }) => {
    await page.locator('[title="Generation guides"]').click()

    // Cleo starts in generation 2, well clear of every line (see the anchor/gap
    // arithmetic in generationGuides.test.ts: generation 1's line sits at y=258 —
    // anchor 89 + 1 * GENERATION_GAP(169)). This drag's raw, unsnapped landing is
    // y=228 (see TRAVEL above), center 257 — 1px short of the line's center, well
    // inside SNAP_THRESHOLD (24) — so it should snap onto it.
    await expect(page.getByTestId('committed')).toContainText('cleo:140,420')

    await dragNodeVertically(page, 'Cleo')

    // Generation 1's line sits at y=258; a node centered on it has top-left y=229.
    await expect(page.getByTestId('committed')).toContainText('cleo:140,229')
  })

  test('with guides hidden, a drag near where a line would be is not snapped', async ({ page }) => {
    // Guides are off (default) for this test — same drag as above, landing on its
    // raw unsnapped y instead of generation 1's line (229).
    await dragNodeVertically(page, 'Cleo')
    await expect(page.getByTestId('committed')).toContainText(`cleo:140,${420 + TRAVEL}`)
  })
})
