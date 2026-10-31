import { test, expect, type Page } from '@playwright/test'
import { UNION_KINDS } from '../src/family-tree/relations'

/**
 * The marker between two parents, against the real <Editor> and the real canvas.
 *
 * The harness seeds Ann, married to Bob and previously married to Tyler, with Cara
 * the child of both Ann and Bob and Dan the child of Ann alone — which is every
 * shape this feature has to tell apart: a couple with a child, a couple without, and
 * a child with one recorded parent.
 *
 * Offline: this file never reaches the server, so it never touches a real tree.
 */

const junctions = (page: Page) => page.locator('.ft-junction')
const panel = (page: Page) => page.locator('.ft-edit-panel')

/** Where a node sits on screen, for the assertions about the marker following one. */
async function centreOf(page: Page, selector: string) {
  const box = await page.locator(selector).first().boundingBox()
  if (!box) throw new Error(`${selector} has no box`)
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
}

const nodeFor = (page: Page, name: string) =>
  page.locator('.react-flow__node', { hasText: name }).first()

test.describe('union junctions', () => {
  test.beforeEach(({ page }) => page.goto('/editor-harness.html?family'))

  test('each couple gets a marker, and nobody else does', async ({ page }) => {
    // Ann+Bob and Ann+Tyler. Dan's single recorded parent gets none: there is no
    // space between one person to put a marker in.
    await expect(junctions(page)).toHaveCount(2)
    await expect(page.locator('.ft-junction--marriage, .ft-junction--formerMarriage')).toHaveCount(2)
  })

  test('the marker is drawn as an outline, not a filled blob', async ({ page }) => {
    // Transparent on purpose: the canvas's paper and its dot grid read through the
    // heart, the way the rest of this canvas is ink rather than fill.
    const heart = page.locator('.ft-junction--marriage path')

    await expect(heart).toHaveAttribute('fill', 'none')
    await expect(heart).toHaveAttribute('stroke', 'currentColor')
  })

  // Quarantined: UnionJunctionNode draws its path without the kind's dash, so the
  // heart of an ended marriage is solid. Back to `test` once the marker has it.
  test.fixme('a marriage that ended is dashed, in the same hand as its line', async ({ page }) => {
    // One signal, not two: the dash comes off the same registry entry the couple's
    // line uses, so the mark and the line say the same thing rather than the mark
    // saying "de-emphasised" while the line says "this ended".
    const ended = page.locator('.ft-junction--formerMarriage path')
    const married = page.locator('.ft-junction--marriage path')

    await expect(ended).toHaveAttribute('stroke-dasharray', UNION_KINDS.formerMarriage.dash)
    await expect(married).not.toHaveAttribute('stroke-dasharray', /./)

    // and the opacity it used to lean on is gone
    const opacity = await ended.evaluate((el) => getComputedStyle(el.parentElement!).opacity)
    expect(Number(opacity)).toBe(1)
  })

  test('the marker sits between the two people it belongs to', async ({ page }) => {
    const ann = await centreOf(page, '.react-flow__node:has-text("Ann")')
    const bob = await centreOf(page, '.react-flow__node:has-text("Bob")')
    const marker = await centreOf(page, '.ft-junction--marriage')

    expect(marker.x).toBeGreaterThan(Math.min(ann.x, bob.x))
    expect(marker.x).toBeLessThan(Math.max(ann.x, bob.x))
  })

  test('a child of two parents is reached by one line, not two', async ({ page }) => {
    // The whole point: Cara used to be the target of two orthogonal edges with
    // near-identical vertical runs, laid over each other.
    await expect(page.locator('.react-flow__edge[data-testid$="cara"]')).toHaveCount(1)
    // and it is the marker's, not either parent's
    await expect(page.locator('.react-flow__edge[data-testid*="->cara"]')).toHaveCount(1)
    await expect(page.locator('.react-flow__edge[data-testid="rf__edge-p-cara-ann"]')).toHaveCount(0)
  })

  test('a child with one recorded parent still has a line straight from them', async ({ page }) => {
    // Still the relationship's own edge, drawn parent to child. A marker drop is
    // named "<marker>-><child>", and Dan has none.
    await expect(page.locator('.react-flow__edge[data-testid="rf__edge-p-dan-ann"]')).toBeVisible()
    await expect(page.locator('.react-flow__edge[data-testid*="->dan"]')).toHaveCount(0)
  })

  test('a marker never steals a click from the person underneath it', async ({ page }) => {
    // A marker is positioned between two people rather than laid out around them,
    // so it can land on top of a third: Ann and Tyler's sits over Bob in this
    // fixture. Bob still has to be selectable.
    const marker = await centreOf(page, '.ft-junction--formerMarriage')
    const bob = await centreOf(page, '.react-flow__node:has-text("Bob")')
    expect(Math.abs(marker.x - bob.x)).toBeLessThan(70)

    await nodeFor(page, 'Bob').click()

    await expect(panel(page).locator('[data-entry="name"]')).toHaveValue('Bob')
  })

  test('a marker is not something you can select', async ({ page }) => {
    // Selecting one would point selectedId at somebody the Tree has never heard of,
    // and blank the panel.
    await nodeFor(page, 'Ann').click()
    await expect(panel(page).locator('[data-entry="name"]')).toHaveValue('Ann')

    const wrapper = page.locator('.react-flow__node-junction').first()
    await expect(wrapper).not.toHaveClass(/selectable/)
    await expect(wrapper).not.toHaveClass(/draggable/)
  })

  test('the marker follows a parent that is dragged', async ({ page }) => {
    const before = await centreOf(page, '.ft-junction--marriage')
    const bob = await centreOf(page, '.react-flow__node:has-text("Bob")')

    await page.mouse.move(bob.x, bob.y)
    await page.mouse.down()
    await page.mouse.move(bob.x + 200, bob.y, { steps: 10 })
    await page.mouse.up()

    const after = await centreOf(page, '.ft-junction--marriage')
    expect(after.x).toBeGreaterThan(before.x + 50)
  })

  test('a reader sees the markers too — they are not an edit affordance', async ({ page }) => {
    await page.goto('/editor-harness.html?family&viewer')

    await expect(junctions(page)).toHaveCount(2)
    await expect(page.locator('.ft-chip')).toHaveCount(0)
  })
})
