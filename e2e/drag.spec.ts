import { test, expect, type Page } from '@playwright/test'

const DX = 40
const STEPS = 6
// d3-drag consumes the first pointer move as the drag start, so the node only
// travels over the remaining steps
const EXPECTED_TRAVEL = (STEPS - 1) * DX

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
    afterDrop: Math.round((await node.boundingBox())!.x),
  }
}

test.describe('node dragging', () => {
  test.beforeEach(({ page }) => page.goto('/editor-harness.html'))

  // Regression: the canvas was fully controlled (`nodes={...}`) with no `onNodesChange`,
  // so React Flow had nowhere to publish in-flight drag positions. The node stayed
  // pinned until onNodeDragStop committed, so the drag read as a jump.
  test('the node tracks the pointer during the drag, not only on drop', async ({ page }) => {
    const { startX, midDrag, afterDrop } = await dragNode(page)

    const travelled = midDrag.map((x) => x - startX)
    expect(
      Math.max(...travelled),
      `node should follow the pointer mid-drag, got ${JSON.stringify(midDrag)}`,
    ).toBeGreaterThan(EXPECTED_TRAVEL * 0.8)

    // smooth, not pinned-then-jump: nearly every step should advance it
    expect(
      travelled.filter((t) => t > 0).length,
      `most drag steps should move the node, got ${JSON.stringify(travelled)}`,
    ).toBeGreaterThanOrEqual(STEPS - 1)

    expect(afterDrop - startX, 'node lands where the pointer dropped it').toBeGreaterThan(
      EXPECTED_TRAVEL * 0.8,
    )
  })

  test('app state is committed once, on drop, not on every drag frame', async ({ page }) => {
    const commits = page.getByTestId('commits')
    const committed = page.getByTestId('committed')
    await expect(committed).toHaveText('p1:120,120')

    const node = page.locator('.react-flow__node')
    await expect(node).toBeVisible()
    const b = (await node.boundingBox())!
    const cx = b.x + b.width / 2
    const cy = b.y + b.height / 2

    await page.mouse.move(cx, cy)
    await page.mouse.down()
    for (let i = 1; i <= STEPS; i++) await page.mouse.move(cx + i * DX, cy)
    await expect(commits, 'no commit should happen mid-drag').toHaveText('none')
    await page.mouse.up()

    await expect(commits).toHaveText(`p1@${120 + EXPECTED_TRAVEL},120`)
    await expect(committed).toHaveText(`p1:${120 + EXPECTED_TRAVEL},120`)
  })

  test('the drop position survives into app state', async ({ page }) => {
    const { beforeDrop, afterDrop } = await dragNode(page)
    expect(afterDrop, 'node must not snap back when app state takes over').toBe(beforeDrop)
  })
})
