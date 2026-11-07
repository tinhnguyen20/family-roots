import { test, expect, type Page } from '@playwright/test'

/**
 * Highlighting relatives, against the real <Editor> and the real canvas.
 *
 * The `?sides` harness seeds three generations either side of Kim — Maya══Miguel
 * over Alice══Uwe and Mona, Pia══Paul over Dave — so every reading has something
 * to include and something to leave out.
 *
 * Offline: this file never reaches the server, so it never touches a real tree.
 */

const nodeFor = (page: Page, name: string) => page.locator('.react-flow__node', { hasText: name }).first()
const option = (page: Page, id: string) => page.locator(`[data-highlight="${id}"]`)
const dimmed = (page: Page) => page.locator('.ft-node--dimmed')

/** The names of the people currently faded back. */
async function dimmedNames(page: Page): Promise<string[]> {
  const names = await dimmed(page).locator('.ft-node-name').allInnerTexts()
  return names.sort()
}

test.describe('highlighting a person\'s relatives', () => {
  test.beforeEach(({ page }) => page.goto('/editor-harness.html?sides'))

  test('immediate family lights the household and dims everyone else', async ({ page }) => {
    await nodeFor(page, 'Kim').click()
    await option(page, 'immediate').click()

    // Kim, Mona, Dave and Sara stay; the grandparents, the aunt, her husband and
    // the cousin fade.
    expect(await dimmedNames(page)).toEqual(['Alice', 'Cleo', 'Maya', 'Miguel', 'Paul', 'Pia', 'Uwe'])
  })

  test('pressing the reading that is already on puts the whole tree back', async ({ page }) => {
    await nodeFor(page, 'Kim').click()
    await option(page, 'side:mona').click()
    await expect(option(page, 'side:mona')).toHaveAttribute('aria-pressed', 'true')

    await option(page, 'side:mona').click()

    await expect(dimmed(page)).toHaveCount(0)
    await expect(option(page, 'side:mona')).toHaveAttribute('aria-pressed', 'false')
  })
})
