import { test, expect } from '@playwright/test'

/**
 * Share on a phone.
 *
 * The desktop topbar only ever offered Share, invite included, in the wide
 * layout — the mobile topbar was a plain swap-in with no equivalent, so
 * anyone who could invite lost the only way to do it the moment the viewport
 * narrowed. Same gate as desktop (`can('invite')`), same control.
 *
 * On a phone the share dialog also offers the phone's own share sheet, where
 * the browser has one: relatives send links from Messages and WhatsApp.
 */
test.describe('sharing a tree on a phone', () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 664 })
  })

  test('Share in the mobile topbar opens the dialog, with the phone’s own share sheet', async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'share', { value: async () => {}, configurable: true })
    })
    await page.goto('/editor-harness.html?family&mobile')
    await expect(page.locator('.react-flow__node').first()).toBeVisible()

    await page.getByText('Share', { exact: true }).click()
    const dialog = page.getByRole('dialog', { name: /Share/ })
    await expect(dialog).toBeVisible()

    await dialog.getByRole('button', { name: 'send…' }).click()
    await expect(page.getByTestId('actions')).toHaveText('sendLink')
  })
})
