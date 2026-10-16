import { test, expect, type Page } from '@playwright/test'

/**
 * A person's name on the canvas, against the real <Editor>.
 *
 * A node is a fixed 140px wide, so a name gets two lines — the given names above,
 * the surname below — and is set smaller when even that is not enough. What this
 * file checks is the promise those two mechanisms make together: the whole name
 * is on the node, never trailing off into an ellipsis.
 *
 * Offline: the `?names` harness never reaches the server, so no real tree is
 * touched.
 */

const nodeFor = (page: Page, name: string) => page.locator('.react-flow__node', { hasText: name }).first()

/** How much wider the text runs than the line it is on. Clipped when positive. */
async function overflowOf(page: Page, selector: string): Promise<number> {
  return page.locator(selector).first().evaluate((el) => {
    const range = document.createRange()
    range.selectNodeContents(el)
    return range.getBoundingClientRect().width - el.getBoundingClientRect().width
  })
}

test.describe('a name on a person node', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/editor-harness.html?names')
    await page.waitForSelector('.ft-node')
    // The name is measured again once the handwriting face has loaded, and it is
    // that second measurement the assertions below are about.
    await page.evaluate(() => document.fonts.ready)
  })

  test('the last word goes on its own line under the rest of the name', async ({ page }) => {
    const node = nodeFor(page, 'Khai')

    await expect(node.locator('.ft-node-name-first')).toHaveText('Nguyễn Thị Minh')
    await expect(node.locator('.ft-node-name-last')).toHaveText('Khai')
  })

  test('a one-word name stays on the top line', async ({ page }) => {
    const node = nodeFor(page, 'Cher')

    await expect(node.locator('.ft-node-name-first')).toHaveText('Cher')
    await expect(node.locator('.ft-node-name-last')).toHaveCount(0)
  })

  test('a name too long for the node is shrunk rather than cut off', async ({ page }) => {
    await expect(nodeFor(page, 'Cunningham').locator('.ft-node-name-last')).toBeVisible()

    expect(await overflowOf(page, '.ft-node-name-first')).toBeLessThanOrEqual(0)
    expect(await overflowOf(page, '.ft-node-name-last')).toBeLessThanOrEqual(0)
  })

  test('a name that fits is left at the size the node is designed at', async ({ page }) => {
    const fitted = nodeFor(page, 'Cher').locator('.ft-node-name-first')

    await expect(fitted).toHaveCSS('font-size', '13px')
  })
})
