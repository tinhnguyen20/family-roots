import { test, expect } from '@playwright/test'

/**
 * Share on a phone.
 *
 * The desktop topbar only ever offered Share, invite included, in the wide
 * layout — the mobile topbar was a plain swap-in with no equivalent, so
 * anyone who could invite lost the only way to do it the moment the viewport
 * narrowed. Same gate as desktop (`can('invite')`), same control.
 */
test.describe('sharing a tree on a phone', () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 664 })
  })

  test('someone who can invite finds Share in the mobile topbar', async ({ page }) => {
    await page.goto('/editor-harness.html?family&mobile')
    await expect(page.locator('.react-flow__node').first()).toBeVisible()

    await expect(page.getByText('Share', { exact: true })).toBeVisible()
  })

  test('a viewer, who cannot invite, sees no Share control', async ({ page }) => {
    await page.goto('/editor-harness.html?family&mobile&viewer')
    await expect(page.locator('.react-flow__node').first()).toBeVisible()

    await expect(page.getByText('Share', { exact: true })).toHaveCount(0)
  })
})
