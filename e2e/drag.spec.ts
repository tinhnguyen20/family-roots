import { test, expect, type Page } from '@playwright/test'

const DX = 40
const STEPS = 6

/** Drags the node right by STEPS*DX, sampling its on-screen x after every pointer move. */
async function dragNode(page: Page) {
  const node = page.locator('.react-flow__node')
  await expect(node).toBeVisible()

  const start = (await node.boundingBox())!
  const cx = start.x + start.width / 2
  const cy = start.y + start.height / 2

  await page.mouse.move(cx, cy)
  await page.mouse.down()

  const midDrag: number[] = []
  for (let i = 1; i <= STEPS; i++) {
    await page.mouse.move(cx + i * DX, cy)
    midDrag.push(Math.round((await node.boundingBox())!.x))
  }
  const beforeDrop = midDrag[midDrag.length - 1]
  await page.mouse.up()

  return {
    startX: Math.round(start.x),
    midDrag,
    beforeDrop,
    afterDrop: Math.round((await node.boundingBox())!.x) }
}

test.describe('node dragging', () => {
  test.beforeEach(({ page }) => page.goto('/editor-harness.html'))

  test('the drop position survives into app state', async ({ page }) => {
    const { beforeDrop, afterDrop } = await dragNode(page)
    expect(afterDrop, 'node must not snap back when app state takes over').toBe(beforeDrop)
  })
})
