import { test, expect, type Page } from '@playwright/test'
import { UNION_KINDS } from '../src/family-tree/relations'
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
})
